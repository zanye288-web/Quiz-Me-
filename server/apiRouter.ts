import { Router } from 'express';
import { requestCorrelationMiddleware, securityHeadersMiddleware } from './securityMiddleware';
import { errorHandlerMiddleware } from './utils/errors';
import { systemRoutes } from './routes/systemRoutes';
import { quizAiRoutes } from './routes/quizAiRoutes';
import { tutorRoutes } from './routes/tutorRoutes';
import { mediaAndExaminerRoutes } from './routes/mediaAndExaminerRoutes';
import { liveAndFeedbackRoutes } from './routes/liveAndFeedbackRoutes';
import { dbRoutes } from './routes/dbRoutes';
import { questionBankRoutes } from './routes/questionBankRoutes';
import { infrastructureRouter } from './routes/v1/infrastructureRoutes';
import { studyWorkspaceRoutes } from './routes/v1/studyWorkspaceRoutes';
import { assistantRoutes } from './routes/v1/assistantRoutes';
import { deepLearningRoutes } from './routes/v1/deepLearningRoutes';
import { dataIntegrationsRoutes } from './routes/v1/dataIntegrationsRoutes';
import { publishingRoutes } from './routes/v1/publishingRoutes';
import { adminOperationsRoutes } from './routes/v1/adminOperationsRoutes';
import { experimentalLearningRoutes } from './routes/v1/experimentalLearningRoutes';
import { teacherWorkspaceRoutes } from './routes/teacherWorkspaceRoutes';
import { schoolSystemRoutes } from './routes/schoolSystemRoutes';
import { performanceMiddleware } from './infra/performanceMonitor';
import { requestLoggingMiddleware } from './infra/logger';
import { API_VERSION } from '../src/domain/sharedModels';

export const apiRouter = Router();

// Request correlation + HTTP security headers + API versioning headers across all /api/* endpoints
apiRouter.use(requestCorrelationMiddleware);
apiRouter.use(securityHeadersMiddleware);
apiRouter.use((req, res, next) => {
  res.setHeader('X-API-Version', API_VERSION);
  res.setHeader('X-API-Supported-Versions', 'v1');
  if (!req.path.startsWith('/v1')) {
    res.setHeader('X-API-Route-Status', 'legacy-alias-v1-available');
  }
  next();
});
apiRouter.use(performanceMiddleware);
apiRouter.use(requestLoggingMiddleware);

// Versioned v1 API surface (infrastructure + core domain routers)
const v1Router = Router();
v1Router.use(infrastructureRouter);
v1Router.use(studyWorkspaceRoutes);
v1Router.use(assistantRoutes);
v1Router.use(deepLearningRoutes);
v1Router.use(dataIntegrationsRoutes);
v1Router.use(publishingRoutes);
v1Router.use(adminOperationsRoutes);
v1Router.use(experimentalLearningRoutes);
v1Router.use(systemRoutes);
v1Router.use(quizAiRoutes);
v1Router.use(tutorRoutes);
v1Router.use(mediaAndExaminerRoutes);
v1Router.use(liveAndFeedbackRoutes);
v1Router.use(dbRoutes);
v1Router.use(questionBankRoutes);
v1Router.use(teacherWorkspaceRoutes);
v1Router.use(schoolSystemRoutes);
apiRouter.use('/v1', v1Router);

// Preserve backward-compatible unversioned /api/* mounts so existing quiz clients continue seamlessly
apiRouter.use(studyWorkspaceRoutes);
apiRouter.use(assistantRoutes);
apiRouter.use(deepLearningRoutes);
apiRouter.use(dataIntegrationsRoutes);
apiRouter.use(publishingRoutes);
apiRouter.use(adminOperationsRoutes);
apiRouter.use(experimentalLearningRoutes);
apiRouter.use(systemRoutes);
apiRouter.use(quizAiRoutes);
apiRouter.use(tutorRoutes);
apiRouter.use(mediaAndExaminerRoutes);
apiRouter.use(liveAndFeedbackRoutes);
apiRouter.use(dbRoutes);
apiRouter.use(questionBankRoutes);
apiRouter.use(teacherWorkspaceRoutes);
apiRouter.use(schoolSystemRoutes);

// Centralized structured error middleware (prevents stack trace / secret leakage)
apiRouter.use(errorHandlerMiddleware);
