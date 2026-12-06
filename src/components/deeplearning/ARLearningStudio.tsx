import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  Camera,
  CheckCircle2,
  Compass,
  Eye,
  Info,
  Move,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import type { ARExperiencePreset, DeviceCapabilitiesProbe } from '../../types/experimentalLearning';
import {
  AR_EXPERIENCE_PRESETS,
  probeDeviceCapabilities,
} from '../../services/experimentalLearningClient';
import { detectSoftwareWebGLRenderer } from '../../services/deepLearningEngines';

function disposeGroup(root: THREE.Object3D) {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) mesh.geometry.dispose();
    const mat = mesh.material;
    if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
    else if (mat) mat.dispose();
  });
}

export const ARLearningStudio: React.FC = () => {
  const [selectedId, setSelectedId] = useState<string>(AR_EXPERIENCE_PRESETS[0].id);
  const [probe, setProbe] = useState<DeviceCapabilitiesProbe | null>(null);
  const [cameraActive, setCameraActive] = useState<boolean>(false);
  const [cameraStatusNote, setCameraStatusNote] = useState<string | null>(null);
  const [anchorScale, setAnchorScale] = useState<number>(1.0);
  const [anchorX, setAnchorX] = useState<number>(0);
  const [anchorZ, setAnchorZ] = useState<number>(0);
  const [force2DFallback, setForce2DFallback] = useState<boolean>(false);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const anchorGroupRef = useRef<THREE.Group | null>(null);
  const requestRenderRef = useRef<(() => void) | null>(null);

  const activePreset: ARExperiencePreset = useMemo(
    () => AR_EXPERIENCE_PRESETS.find((p) => p.id === selectedId) || AR_EXPERIENCE_PRESETS[0],
    [selectedId]
  );

  useEffect(() => {
    let active = true;
    probeDeviceCapabilities()
      .then((res) => {
        if (!active) return;
        setProbe(res);
        if (res.recommendedMode === 'accessible_2d_fallback') {
          setForce2DFallback(true);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  // Stop camera stream cleanly on unmount
  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
  }, []);

  const toggleCameraBackdrop = async () => {
    if (cameraActive) {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
      setCameraActive(false);
      setCameraStatusNote('Camera backdrop stopped; spatial tabletop mode active.');
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraStatusNote(
        'Browser camera API is unavailable in this environment. Continuing in Spatial WebGL Tabletop mode.'
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }
      setCameraActive(true);
      setCameraStatusNote('Live camera backdrop active behind spatial 3D anchor.');
    } catch {
      setCameraStatusNote(
        'Camera permission denied or no camera device detected. Gracefully using Spatial WebGL Tabletop grid.'
      );
      setCameraActive(false);
    }
  };

  // Update anchor transform interactively
  useEffect(() => {
    if (anchorGroupRef.current) {
      anchorGroupRef.current.position.set(anchorX, 0, anchorZ);
      anchorGroupRef.current.scale.setScalar(anchorScale);
      requestRenderRef.current?.();
    }
  }, [anchorScale, anchorX, anchorZ]);

  // WebGL Spatial AR Anchor Renderer
  useEffect(() => {
    if (force2DFallback) return;
    const container = stageRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'default',
      });
    } catch {
      setForce2DFallback(true);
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
    const height = Math.max(320, container.clientHeight);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;

    container.innerHTML = '';
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    const envTarget = pmrem.fromScene(room, 0.04);
    scene.environment = envTarget.texture;
    room.dispose();
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 60);
    camera.position.set(3.4, 2.7, 4.0);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.minDistance = 1.8;
    controls.maxDistance = 9.0;
    controls.target.set(0, 0.5, 0);

    const hemi = new THREE.HemisphereLight(0xffffff, 0x334155, 0.9);
    scene.add(hemi);
    const dir = new THREE.DirectionalLight(0xffffff, 1.4);
    dir.position.set(4, 7, 4);
    scene.add(dir);

    // Spatial Tabletop Calibration Grid (visible when camera overlay is off)
    const gridHelper = new THREE.GridHelper(5, 10, 0x0d9488, 0x94a3b8);
    gridHelper.position.y = -0.02;
    scene.add(gridHelper);

    const anchorGroup = new THREE.Group();
    const ringReticle = new THREE.Mesh(
      new THREE.RingGeometry(0.45, 0.55, 48),
      new THREE.MeshBasicMaterial({ color: 0x0d9488, side: THREE.DoubleSide })
    );
    ringReticle.rotation.x = -Math.PI / 2;
    ringReticle.position.y = 0.01;
    anchorGroup.add(ringReticle);

    if (activePreset.modelKind === 'atom_orbital') {
      const nucleus = new THREE.Mesh(
        new THREE.SphereGeometry(0.26, 20, 18),
        new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.3 })
      );
      nucleus.position.y = 0.85;
      anchorGroup.add(nucleus);

      [0.85, 1.35].forEach((r, idx) => {
        const orbit = new THREE.Mesh(
          new THREE.TorusGeometry(r, 0.025, 12, 60),
          new THREE.MeshStandardMaterial({
            color: idx === 0 ? 0x38bdf8 : 0x10b981,
            roughness: 0.35,
          })
        );
        orbit.position.y = 0.85;
        orbit.rotation.x = idx === 0 ? Math.PI / 2.3 : Math.PI / 3.2;
        orbit.rotation.y = idx * 0.65;
        anchorGroup.add(orbit);
      });
    } else if (activePreset.modelKind === 'dna_helix') {
      for (let i = 0; i < 8; i++) {
        const ang = (i / 7) * Math.PI * 1.8;
        const y = 0.25 + i * 0.2;
        const bar = new THREE.Mesh(
          new THREE.CylinderGeometry(0.04, 0.04, 1.1, 10),
          new THREE.MeshStandardMaterial({ color: i % 2 === 0 ? 0x10b981 : 0xf59e0b })
        );
        bar.position.set(0, y, 0);
        bar.rotation.z = Math.PI / 2;
        bar.rotation.y = ang;
        anchorGroup.add(bar);
      }
    } else {
      const sun = new THREE.Mesh(
        new THREE.SphereGeometry(0.32, 22, 18),
        new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: 0.5 })
      );
      sun.position.y = 0.75;
      anchorGroup.add(sun);

      [0.75, 1.25].forEach((r, idx) => {
        const track = new THREE.Mesh(
          new THREE.TorusGeometry(r, 0.015, 8, 56),
          new THREE.MeshStandardMaterial({ color: 0x94a3b8 })
        );
        track.rotation.x = Math.PI / 2;
        track.position.y = 0.75;
        anchorGroup.add(track);

        const body = new THREE.Mesh(
          new THREE.SphereGeometry(idx === 0 ? 0.11 : 0.15, 16, 14),
          new THREE.MeshStandardMaterial({ color: idx === 0 ? 0x3b82f6 : 0xef4444 })
        );
        body.position.set(r, 0.75, 0);
        anchorGroup.add(body);
      });
    }

    anchorGroup.position.set(anchorX, 0, anchorZ);
    anchorGroup.scale.setScalar(anchorScale);
    scene.add(anchorGroup);
    anchorGroupRef.current = anchorGroup;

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

    const ro = new ResizeObserver(() => {
      const w = Math.max(300, container.clientWidth);
      const h = Math.max(320, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    });
    ro.observe(container);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setForce2DFallback(true);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);

    return () => {
      requestRenderRef.current = null;
      anchorGroupRef.current = null;
      ro.disconnect();
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      controls.dispose();
      disposeGroup(scene);
      envTarget.dispose();
      renderer.dispose();
    };
  }, [activePreset, force2DFallback]);

  const handleViewportKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowLeft') setAnchorX((x) => Math.max(-1.6, Number((x - 0.2).toFixed(2))));
    else if (e.key === 'ArrowRight') setAnchorX((x) => Math.min(1.6, Number((x + 0.2).toFixed(2))));
    else if (e.key === 'ArrowUp') setAnchorZ((z) => Math.max(-1.6, Number((z - 0.2).toFixed(2))));
    else if (e.key === 'ArrowDown') setAnchorZ((z) => Math.min(1.6, Number((z + 0.2).toFixed(2))));
    else if (e.key === '+' || e.key === '=') setAnchorScale((s) => Math.min(1.8, Number((s + 0.1).toFixed(2))));
    else if (e.key === '-') setAnchorScale((s) => Math.max(0.5, Number((s - 0.1).toFixed(2))));
    else if (e.key.toLowerCase() === 'r') {
      setAnchorX(0);
      setAnchorZ(0);
      setAnchorScale(1.0);
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="space-y-0.5">
          <div className="font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            <span>AR Learning Experiences · Experimental</span>
          </div>
          <p className="text-slate-600 dark:text-slate-400">
            {probe?.fallbackReason || 'Probing device WebXR / camera / WebGL capabilities...'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void toggleCameraBackdrop()}
            className={`px-3 py-2 rounded-xl font-semibold border cursor-pointer flex items-center gap-1.5 ${
              cameraActive
                ? 'bg-teal-600 text-white border-teal-600'
                : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200'
            }`}
          >
            <Camera className="w-3.5 h-3.5" />
            <span>{cameraActive ? 'Stop Camera Backdrop' : 'Enable Camera Backdrop'}</span>
          </button>
          <button
            type="button"
            onClick={() => setForce2DFallback((v) => !v)}
            className="px-3 py-2 rounded-xl font-semibold border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer flex items-center gap-1.5"
          >
            <Eye className="w-3.5 h-3.5" />
            <span>{force2DFallback ? 'Use Spatial 3D Stage' : '2D Tabletop Fallback'}</span>
          </button>
        </div>
      </div>

      {cameraStatusNote && (
        <div className="px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-200">
          {cameraStatusNote}
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {AR_EXPERIENCE_PRESETS.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => setSelectedId(p.id)}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold border cursor-pointer ${
              selectedId === p.id
                ? 'bg-teal-600 text-white border-teal-600'
                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
            }`}
          >
            {p.discipline}: {p.title}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div
          tabIndex={0}
          onKeyDown={handleViewportKeyDown}
          aria-label="AR spatial viewport. Use Arrow keys to reposition anchor, plus or minus to scale, R to reset."
          className="lg:col-span-8 relative rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden bg-slate-950 min-h-[380px] flex flex-col justify-between focus:outline-none focus:ring-2 focus:ring-teal-500"
        >
          {cameraActive && (
            <video
              ref={videoRef}
              playsInline
              muted
              className="absolute inset-0 w-full h-full object-cover opacity-80 pointer-events-none"
            />
          )}

          {force2DFallback ? (
            <div className="relative z-10 flex-1 flex flex-col items-center justify-center p-6 bg-slate-50 dark:bg-slate-950 text-center space-y-3">
              <svg viewBox="0 0 360 220" className="w-full max-w-md h-52" role="img" aria-label="2D spatial placement schematic">
                <rect x="20" y="20" width="320" height="180" rx="12" fill="none" stroke="#94a3b8" strokeDasharray="5 4" />
                <g transform={`translate(${180 + anchorX * 60}, ${110 + anchorZ * 40}) scale(${anchorScale})`}>
                  <circle r="38" fill="none" stroke="#0d9488" strokeWidth="2.5" />
                  <circle r="12" fill="#6366f1" />
                </g>
              </svg>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                2D Spatial Placement Fallback · Offset ({anchorX.toFixed(1)}, {anchorZ.toFixed(1)}) · Scale {anchorScale.toFixed(1)}×
              </p>
            </div>
          ) : (
            <div ref={stageRef} className="relative z-10 w-full h-[360px]" />
          )}

          {/* Solid Bottom Placement Dock */}
          <div className="relative z-20 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-3 flex-wrap">
              <label className="flex items-center gap-2 font-medium text-slate-700 dark:text-slate-300">
                <Move className="w-3.5 h-3.5 text-teal-600" />
                <span>Scale:</span>
                <input
                  type="range"
                  min={0.5}
                  max={1.8}
                  step={0.1}
                  value={anchorScale}
                  onChange={(e) => setAnchorScale(Number(e.target.value))}
                  className="w-24 accent-teal-600"
                />
                <span className="font-mono tabular-nums">{anchorScale.toFixed(1)}×</span>
              </label>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setAnchorX((x) => Math.max(-1.6, Number((x - 0.3).toFixed(2))))}
                  className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 cursor-pointer"
                >
                  Left
                </button>
                <button
                  type="button"
                  onClick={() => setAnchorX((x) => Math.min(1.6, Number((x + 0.3).toFixed(2))))}
                  className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 cursor-pointer"
                >
                  Right
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setAnchorX(0);
                setAnchorZ(0);
                setAnchorScale(1.0);
              }}
              className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 cursor-pointer flex items-center gap-1"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Re-center Anchor</span>
            </button>
          </div>
        </div>

        <div className="lg:col-span-4 rounded-2xl p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4 text-xs">
          <div>
            <div className="font-semibold text-teal-600 dark:text-teal-400">
              {activePreset.discipline} · {activePreset.targetAnchorDescription}
            </div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white mt-1">
              {activePreset.title}
            </h3>
          </div>

          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 space-y-1">
            <div className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
              <Compass className="w-3.5 h-3.5 text-teal-600" />
              <span>Hardware Detection Matrix</span>
            </div>
            <div className="text-[11px] text-slate-600 dark:text-slate-300 space-y-0.5 tabular-nums">
              <div>WebGL Ready: {probe?.webglSupported ? 'Yes' : 'No'} ({probe?.isSoftwareWebGL ? 'Software' : 'Hardware'})</div>
              <div>WebXR AR: {probe?.webXrArSupported ? 'Supported' : 'Not detected (Tabletop mode)'}</div>
              <div>Reduced Motion: {probe?.prefersReducedMotion ? 'Active' : 'Off'}</div>
            </div>
          </div>

          <div className="p-3 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200 flex gap-2">
            <Info className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <strong>Physical Scale Calibration:</strong> {activePreset.physicalScaleNote}
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="font-bold text-slate-800 dark:text-slate-200">Spatial Inquiry Prompts</div>
            <ul className="space-y-1.5">
              {activePreset.keyObservations.map((obs, idx) => (
                <li key={idx} className="flex items-start gap-2 text-slate-600 dark:text-slate-300">
                  <CheckCircle2 className="w-3.5 h-3.5 text-teal-600 shrink-0 mt-0.5" />
                  <span>{obs}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
};
