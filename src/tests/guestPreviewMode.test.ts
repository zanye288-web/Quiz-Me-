import assert from 'node:assert/strict';
import type { Response, NextFunction } from 'express';
import { requireAuth, requireAuthOrGuestPreview, type AuthRequest } from '../middleware/auth';

function createMockReqRes(headers: Record<string, string>, ip = '198.51.100.42') {
  const req = {
    headers,
    ip,
    socket: { remoteAddress: ip },
  } as unknown as AuthRequest;

  let statusCode = 200;
  let body: any = null;
  const responseHeaders: Record<string, string> = {};

  const res = {
    status(code: number) {
      statusCode = code;
      return this;
    },
    json(payload: unknown) {
      body = payload;
      return this;
    },
    setHeader(k: string, v: string) {
      responseHeaders[k] = v;
    },
  } as unknown as Response;

  return {
    req,
    res,
    getResult: () => ({ statusCode, body, responseHeaders }),
  };
}

export async function runGuestPreviewModeTests(): Promise<{ passed: number; failed: number }> {
  let passed = 0;
  let failed = 0;

  async function test(name: string, fn: () => Promise<void> | void) {
    try {
      await fn();
      passed++;
    } catch (err) {
      failed++;
      console.error(`FAIL [guestPreviewMode.test.ts]: ${name}`, err);
    }
  }

  await test('requireAuth rejects unauthenticated requests even with X-QuizMe-Preview: guest', async () => {
    const { req, res, getResult } = createMockReqRes({ 'x-quizme-preview': 'guest' });
    let nextCalled = false;
    const next: NextFunction = () => {
      nextCalled = true;
    };
    await requireAuth(req, res, next);
    assert.equal(nextCalled, false);
    assert.equal(getResult().statusCode, 401);
  });

  await test('requireAuthOrGuestPreview rejects requests missing both Bearer token and preview header', async () => {
    const { req, res, getResult } = createMockReqRes({});
    let nextCalled = false;
    await requireAuthOrGuestPreview(req, res, () => {
      nextCalled = true;
    });
    assert.equal(nextCalled, false);
    assert.equal(getResult().statusCode, 401);
  });

  await test('requireAuthOrGuestPreview rejects invalid Bearer token without downgrading to guest', async () => {
    const { req, res, getResult } = createMockReqRes({
      authorization: 'Bearer invalid.jwt.token',
      'x-quizme-preview': 'guest',
    });
    let nextCalled = false;
    await requireAuthOrGuestPreview(req, res, () => {
      nextCalled = true;
    });
    assert.equal(nextCalled, false);
    assert.equal(getResult().statusCode, 401);
  });

  await test('requireAuthOrGuestPreview allows explicit X-QuizMe-Preview: guest and enforces IP rate limit', async () => {
    const testIp = '203.0.113.77';
    let allowedCount = 0;
    let rateLimitedStatus = 0;

    for (let i = 0; i < 16; i++) {
      const { req, res, getResult } = createMockReqRes({ 'x-quizme-preview': 'guest' }, testIp);
      let nextCalled = false;
      await requireAuthOrGuestPreview(req, res, () => {
        nextCalled = true;
      });
      if (nextCalled) {
        allowedCount++;
        assert.equal(req.isGuestPreview, true);
        assert.equal(req.user, undefined);
      } else {
        rateLimitedStatus = getResult().statusCode;
      }
    }

    assert.equal(allowedCount, 15, 'Should allow up to 15 burst requests per minute per guest IP');
    assert.equal(rateLimitedStatus, 429, 'Should rate-limit 16th guest burst request with HTTP 429');
  });

  console.log(`Guest Preview Mode Tests: ${passed} passed, ${failed} failed.`);
  return { passed, failed };
}
