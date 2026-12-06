import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  ChevronDown,
  ChevronUp,
  Compass,
  Eye,
  MapPin,
  RotateCcw,
} from 'lucide-react';
import type { EducationalWorldLandmark, EducationalWorldPreset } from '../../types/experimentalLearning';
import { EDUCATIONAL_WORLD_PRESETS } from '../../services/experimentalLearningClient';
import { detectSoftwareWebGLRenderer } from '../../services/deepLearningEngines';

function disposeWorldTree(root: THREE.Object3D) {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) mesh.geometry.dispose();
    const mat = mesh.material;
    if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
    else if (mat) mat.dispose();
  });
}

export const EducationalWorldsStudio: React.FC = () => {
  const [selectedWorldId, setSelectedWorldId] = useState<string>(EDUCATIONAL_WORLD_PRESETS[0].id);
  const [selectedLandmarkId, setSelectedLandmarkId] = useState<string>(
    EDUCATIONAL_WORLD_PRESETS[0].landmarks[0].id
  );
  const [avatarPos, setAvatarPos] = useState<{ x: number; z: number }>({ x: 0, z: 1.8 });
  const [dockOpen, setDockOpen] = useState<boolean>(true);
  const [force2DMap, setForce2DMap] = useState<boolean>(() =>
    typeof window !== 'undefined' &&
    Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches)
  );
  const [sceneStatus, setSceneStatus] = useState<'initializing' | 'ready' | 'fallback_2d'>('initializing');

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const avatarMeshRef = useRef<THREE.Group | null>(null);
  const requestRenderRef = useRef<(() => void) | null>(null);

  const activeWorld: EducationalWorldPreset = useMemo(
    () => EDUCATIONAL_WORLD_PRESETS.find((w) => w.id === selectedWorldId) || EDUCATIONAL_WORLD_PRESETS[0],
    [selectedWorldId]
  );

  const selectedLandmark: EducationalWorldLandmark = useMemo(
    () =>
      activeWorld.landmarks.find((l) => l.id === selectedLandmarkId) || activeWorld.landmarks[0],
    [activeWorld, selectedLandmarkId]
  );

  useEffect(() => {
    setSelectedLandmarkId(activeWorld.landmarks[0].id);
    setAvatarPos({ x: 0, z: 1.8 });
  }, [activeWorld]);

  useEffect(() => {
    if (avatarMeshRef.current) {
      avatarMeshRef.current.position.set(avatarPos.x, 0.35, avatarPos.z);
      requestRenderRef.current?.();
    }
  }, [avatarPos]);

  useEffect(() => {
    if (force2DMap) {
      setSceneStatus('fallback_2d');
      return;
    }
    const container = viewportRef.current;
    if (!container) return;
    setSceneStatus('initializing');

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'default' });
    } catch {
      setForce2DMap(true);
      setSceneStatus('fallback_2d');
      return;
    }

    let isSoftwareGl = false;
    try {
      const gl = renderer.getContext();
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      const raw = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : '';
      isSoftwareGl = detectSoftwareWebGLRenderer(raw);
    } catch {
      isSoftwareGl = false;
    }

    const width = Math.max(300, container.clientWidth);
    const height = Math.max(340, container.clientHeight);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.shadowMap.enabled = !isSoftwareGl;

    container.innerHTML = '';
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(
      activeWorld.biomeTheme === 'observatory' ? 0x0f172a : 0xf1f5f9
    );

    const pmrem = new THREE.PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    const envTarget = pmrem.fromScene(room, 0.04);
    scene.environment = envTarget.texture;
    room.dispose();
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(46, width / height, 0.1, 100);
    camera.position.set(0, 5.8, 7.6);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.maxPolarAngle = Math.PI / 2.15;
    controls.minDistance = 4;
    controls.maxDistance = 14;
    controls.target.set(0, 0.6, -1.5);

    const hemi = new THREE.HemisphereLight(0xffffff, 0x334155, 0.85);
    scene.add(hemi);
    const sun = new THREE.DirectionalLight(0xffffff, 1.3);
    sun.position.set(6, 9, 5);
    scene.add(sun);

    // Courtyard platform
    const ground = new THREE.Mesh(
      new THREE.CylinderGeometry(6.2, 6.4, 0.3, 48),
      new THREE.MeshStandardMaterial({
        color: activeWorld.biomeTheme === 'observatory' ? 0x1e293b : 0xe2e8f0,
        roughness: 0.85,
      })
    );
    ground.position.set(0, -0.15, -1.2);
    scene.add(ground);

    const grid = new THREE.GridHelper(10, 14, 0x0d9488, 0x64748b);
    grid.position.set(0, 0.01, -1.2);
    scene.add(grid);

    // Build Composite 3-part Landmarks
    const landmarkGroup = new THREE.Group();
    activeWorld.landmarks.forEach((lm, idx) => {
      const station = new THREE.Group();
      station.position.set(lm.position[0], 0, lm.position[2]);
      station.userData.landmarkId = lm.id;

      const pedestal = new THREE.Mesh(
        new THREE.CylinderGeometry(0.65, 0.8, 0.35, 24),
        new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.6 })
      );
      pedestal.position.y = 0.18;
      pedestal.userData.landmarkId = lm.id;
      station.add(pedestal);

      const sculptureGeo =
        idx === 0
          ? new THREE.TorusGeometry(0.45, 0.12, 16, 40)
          : idx === 1
          ? new THREE.OctahedronGeometry(0.55)
          : new THREE.ConeGeometry(0.5, 1.0, 24);
      const sculpture = new THREE.Mesh(
        sculptureGeo,
        new THREE.MeshStandardMaterial({
          color: new THREE.Color(lm.colorHex),
          roughness: 0.3,
          metalness: 0.25,
        })
      );
      sculpture.position.y = lm.position[1];
      sculpture.userData.landmarkId = lm.id;
      station.add(sculpture);

      const beaconRing = new THREE.Mesh(
        new THREE.RingGeometry(0.85, 0.96, 36),
        new THREE.MeshBasicMaterial({
          color: new THREE.Color(lm.colorHex),
          side: THREE.DoubleSide,
        })
      );
      beaconRing.rotation.x = -Math.PI / 2;
      beaconRing.position.y = 0.02;
      beaconRing.userData.landmarkId = lm.id;
      station.add(beaconRing);

      landmarkGroup.add(station);
    });
    scene.add(landmarkGroup);

    // Learner Explorer Avatar
    const explorer = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.22, 0.35, 8, 16),
      new THREE.MeshStandardMaterial({ color: 0x0d9488, roughness: 0.35 })
    );
    explorer.add(body);
    explorer.position.set(avatarPos.x, 0.35, avatarPos.z);
    scene.add(explorer);
    avatarMeshRef.current = explorer;

    // Click to inspect landmark
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const onPointerDown = (ev: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(landmarkGroup.children, true);
      if (hits.length > 0) {
        const lid = hits[0].object.userData?.landmarkId;
        if (lid) {
          setSelectedLandmarkId(lid);
        }
      }
    };
    renderer.domElement.addEventListener('pointerdown', onPointerDown);

    let rafPending = false;
    const renderNow = () => {
      rafPending = false;
      controls.update();
      renderer.render(scene, camera);
    };
    const requestRender = () => {
      if (rafPending) return;
      rafPending = true;
      requestAnimationFrame(renderNow);
    };
    requestRenderRef.current = requestRender;
    controls.addEventListener('change', requestRender);

    renderNow();
    setSceneStatus('ready');

    const ro = new ResizeObserver(() => {
      const w = Math.max(300, container.clientWidth);
      const h = Math.max(340, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    });
    ro.observe(container);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setForce2DMap(true);
      setSceneStatus('fallback_2d');
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);

    return () => {
      requestRenderRef.current = null;
      avatarMeshRef.current = null;
      ro.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      controls.dispose();
      disposeWorldTree(scene);
      envTarget.dispose();
      renderer.dispose();
    };
  }, [activeWorld, force2DMap]);

  const moveAvatar = (dx: number, dz: number) => {
    setAvatarPos((prev) => {
      const nx = Math.max(-4.5, Math.min(4.5, Number((prev.x + dx).toFixed(2))));
      const nz = Math.max(-4.5, Math.min(3.5, Number((prev.z + dz).toFixed(2))));
      // Auto-select closest landmark when stepping near it
      let closest = selectedLandmark;
      let bestDist = Infinity;
      for (const lm of activeWorld.landmarks) {
        const dist = Math.hypot(nx - lm.position[0], nz - lm.position[2]);
        if (dist < bestDist) {
          bestDist = dist;
          closest = lm;
        }
      }
      if (bestDist < 1.8) {
        setSelectedLandmarkId(closest.id);
      }
      return { x: nx, z: nz };
    });
  };

  const handleKeyMove = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const k = e.key.toLowerCase();
    if (k === 'w' || e.key === 'ArrowUp') {
      e.preventDefault();
      moveAvatar(0, -0.45);
    } else if (k === 's' || e.key === 'ArrowDown') {
      e.preventDefault();
      moveAvatar(0, 0.45);
    } else if (k === 'a' || e.key === 'ArrowLeft') {
      e.preventDefault();
      moveAvatar(-0.45, 0);
    } else if (k === 'd' || e.key === 'ArrowRight') {
      e.preventDefault();
      moveAvatar(0.45, 0);
    }
  };

  const travelToLandmark = (lm: EducationalWorldLandmark) => {
    setSelectedLandmarkId(lm.id);
    setAvatarPos({ x: lm.position[0], z: Math.min(3.2, lm.position[2] + 1.0) });
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div>
          <div className="font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Compass className="w-4 h-4 text-teal-600" />
            <span>Interactive Educational Worlds · Experimental</span>
          </div>
          <p className="text-slate-600 dark:text-slate-400">
            Navigate landmarks with WASD / Arrow keys or select any concept pavilion directly.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {EDUCATIONAL_WORLD_PRESETS.map((w) => (
            <button
              key={w.id}
              type="button"
              onClick={() => setSelectedWorldId(w.id)}
              className={`px-3 py-1.5 rounded-xl font-semibold border cursor-pointer ${
                activeWorld.id === w.id
                  ? 'bg-teal-600 text-white border-teal-600'
                  : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300'
              }`}
            >
              {w.title}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setForce2DMap((v) => !v)}
            className="px-3 py-1.5 rounded-xl font-semibold border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 cursor-pointer flex items-center gap-1"
          >
            <Eye className="w-3.5 h-3.5" />
            <span>{force2DMap ? '3D World View' : '2D Calm Map'}</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div
          tabIndex={0}
          onKeyDown={handleKeyMove}
          aria-label="Interactive Educational World canvas. Use WASD or Arrow keys to move explorer beacon."
          className="lg:col-span-8 relative rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden bg-slate-900 min-h-[390px] flex flex-col justify-between focus:outline-none focus:ring-2 focus:ring-teal-500"
        >
          {force2DMap ? (
            <div className="flex-1 bg-slate-50 dark:bg-slate-950 p-6 flex flex-col items-center justify-center space-y-3">
              <svg viewBox="0 0 460 250" className="w-full max-w-lg h-56" role="img" aria-label="2D Landmark World Map">
                <rect x="20" y="20" width="420" height="210" rx="16" fill="none" stroke="#94a3b8" strokeDasharray="4 4" />
                {activeWorld.landmarks.map((lm) => {
                  const sx = 230 + lm.position[0] * 42;
                  const sy = 150 + lm.position[2] * 32;
                  const active = lm.id === selectedLandmark.id;
                  return (
                    <g key={lm.id} onClick={() => travelToLandmark(lm)} className="cursor-pointer">
                      <circle cx={sx} cy={sy} r={active ? 18 : 14} fill={lm.colorHex} stroke={active ? '#0f172a' : '#ffffff'} strokeWidth={2.5} />
                      <text x={sx} y={sy + 28} textAnchor="middle" fontSize="10" fill="#475569">
                        {lm.title.slice(0, 20)}
                      </text>
                    </g>
                  );
                })}
                <circle
                  cx={230 + avatarPos.x * 42}
                  cy={150 + avatarPos.z * 32}
                  r="8"
                  fill="#0d9488"
                  stroke="#ffffff"
                  strokeWidth="2"
                />
              </svg>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                2D Reduced-Motion Courtyard Map · Click any landmark or use Arrow/WASD keys.
              </p>
            </div>
          ) : (
            <div ref={viewportRef} className="w-full h-[360px]" />
          )}

          {/* Collapsible Bottom Navigation Dock (Opaque surface, no backdrop-blur) */}
          <div className="bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 px-4 py-2.5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                <span className="font-semibold">{activeWorld.title}</span>
                <span className="text-[11px] text-slate-500">
                  · {sceneStatus === 'initializing' ? 'Initializing WebGL...' : sceneStatus === 'fallback_2d' ? '2D Map Mode' : 'Scene Ready'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setDockOpen((o) => !o)}
                className="px-2 py-1 rounded text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1 cursor-pointer"
              >
                <span>{dockOpen ? 'Hide Nav' : 'Show Nav'}</span>
                {dockOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
              </button>
            </div>
            {dockOpen && (
              <div className="mt-2 pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <button type="button" onClick={() => moveAvatar(-0.6, 0)} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 cursor-pointer">Step Left (A)</button>
                  <button type="button" onClick={() => moveAvatar(0, -0.6)} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 cursor-pointer">Forward (W)</button>
                  <button type="button" onClick={() => moveAvatar(0, 0.6)} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 cursor-pointer">Back (S)</button>
                  <button type="button" onClick={() => moveAvatar(0.6, 0)} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 cursor-pointer">Right (D)</button>
                </div>
                <button
                  type="button"
                  onClick={() => setAvatarPos({ x: 0, z: 1.8 })}
                  className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset Beacon</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Landmark Concept Inspector */}
        <div className="lg:col-span-4 rounded-2xl p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4 text-xs">
          <div>
            <div className="font-semibold text-teal-600 dark:text-teal-400">
              {selectedLandmark.subject} · Interactive Pavilion
            </div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white mt-1">
              {selectedLandmark.title}
            </h3>
            <p className="text-slate-600 dark:text-slate-300 mt-1.5 leading-relaxed">
              {selectedLandmark.conceptSummary}
            </p>
          </div>

          <div className="p-3.5 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800 space-y-1">
            <div className="font-bold text-indigo-900 dark:text-indigo-200">Inquiry Challenge</div>
            <p className="text-indigo-800 dark:text-indigo-300 leading-relaxed">
              {selectedLandmark.inquiryPrompt}
            </p>
          </div>

          <div className="space-y-2">
            <div className="font-bold text-slate-700 dark:text-slate-300">Fast-Travel Landmarks</div>
            {activeWorld.landmarks.map((lm) => (
              <button
                key={lm.id}
                type="button"
                onClick={() => travelToLandmark(lm)}
                className={`w-full text-left p-2.5 rounded-xl border flex items-center justify-between cursor-pointer ${
                  lm.id === selectedLandmark.id
                    ? 'border-teal-500 bg-teal-50/60 dark:bg-teal-950/30'
                    : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                <span className="font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                  <MapPin className="w-3.5 h-3.5" style={{ color: lm.colorHex }} />
                  <span>{lm.title}</span>
                </span>
                <span className="text-[11px] text-slate-500">{lm.subject}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
