import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  Atom,
  ChevronDown,
  ChevronUp,
  Eye,
  Info,
  Layers,
  Pause,
  Play,
  RotateCcw,
  Sun,
} from 'lucide-react';
import type {
  Model3DId,
  Model3DLightingPreset,
  Model3DPartInfo,
} from '../../types/deepLearning';
import {
  MODEL_3D_CATALOG,
  detectSoftwareWebGLRenderer,
} from '../../services/deepLearningEngines';

interface AnimatedNode {
  mesh: THREE.Object3D;
  basePos: THREE.Vector3;
  explodeDir: THREE.Vector3;
  orbitRadius?: number;
  orbitSpeed?: number;
  orbitOffset?: number;
  orbitTiltX?: number;
}

function disposeObject3DTree(root: THREE.Object3D) {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) {
      mesh.geometry.dispose();
    }
    const mat = mesh.material;
    if (Array.isArray(mat)) {
      mat.forEach((m) => m.dispose());
    } else if (mat) {
      mat.dispose();
    }
  });
}

export const Interactive3DModelStudio: React.FC = () => {
  const [selectedModelId, setSelectedModelId] = useState<Model3DId>('carbon_atom');
  const [lightingPreset, setLightingPreset] = useState<Model3DLightingPreset>('studio_clean');
  const [explodedFactor, setExplodedFactor] = useState<number>(0);
  const [isAnimating, setIsAnimating] = useState<boolean>(true);
  const [force2DFallback, setForce2DFallback] = useState<boolean>(false);
  const [webglUnavailableReason, setWebglUnavailableReason] = useState<string | null>(null);
  const [isSoftwareGl, setIsSoftwareGl] = useState<boolean>(false);
  const [dockOpen, setDockOpen] = useState<boolean>(true);
  const [loadingStage, setLoadingStage] = useState<'initializing' | 'ready' | 'fallback_2d'>('initializing');
  const [showDataTable, setShowDataTable] = useState<boolean>(false);
  const [selectedPart, setSelectedPart] = useState<Model3DPartInfo | null>(
    MODEL_3D_CATALOG[0].parts[0]
  );

  const containerRef = useRef<HTMLDivElement | null>(null);
  const explodedRef = useRef<number>(explodedFactor);
  const animatingRef = useRef<boolean>(isAnimating);
  const nodesRef = useRef<AnimatedNode[]>([]);
  const requestRenderRef = useRef<(() => void) | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const modelGroupRef = useRef<THREE.Group | null>(null);

  explodedRef.current = explodedFactor;
  animatingRef.current = isAnimating;

  const activeModel = useMemo(
    () => MODEL_3D_CATALOG.find((m) => m.id === selectedModelId) || MODEL_3D_CATALOG[0],
    [selectedModelId]
  );

  useEffect(() => {
    setSelectedPart(activeModel.parts[0] || null);
  }, [activeModel]);

  useEffect(() => {
    if (requestRenderRef.current) {
      requestRenderRef.current();
    }
  }, [explodedFactor, isAnimating]);

  useEffect(() => {
    if (force2DFallback) {
      setLoadingStage('fallback_2d');
      return;
    }
    const container = containerRef.current;
    if (!container) return;
    setLoadingStage('initializing');

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion) {
      setIsAnimating(false);
    }

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        powerPreference: 'default',
      });
    } catch {
      setWebglUnavailableReason(
        'WebGL hardware acceleration is unavailable on this browser context. Switched to interactive 2D schematic view.'
      );
      setForce2DFallback(true);
      setLoadingStage('fallback_2d');
      return;
    }

    const gl = renderer.getContext();
    let softwareDetected = false;
    try {
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      const rawRenderer = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : '';
      softwareDetected = detectSoftwareWebGLRenderer(rawRenderer);
    } catch {
      softwareDetected = false;
    }
    setIsSoftwareGl(softwareDetected);
    setWebglUnavailableReason(null);

    const width = Math.max(300, container.clientWidth);
    const height = Math.max(320, container.clientHeight);
    renderer.setPixelRatio(softwareDetected ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = lightingPreset === 'dark_observatory' ? 1.15 : 1.0;
    renderer.shadowMap.enabled = !softwareDetected;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    container.innerHTML = '';
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const bgHex =
      lightingPreset === 'dark_observatory'
        ? 0x0b1220
        : lightingPreset === 'high_contrast'
          ? 0xf8fafc
          : 0xf1f5f9;
    scene.background = new THREE.Color(bgHex);

    // PMREM studio environment lighting
    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(44, width / height, 0.1, 100);
    camera.position.set(4.8, 3.3, 5.4);
    cameraRef.current = camera;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !softwareDetected;
    controls.dampingFactor = 0.07;
    controls.minDistance = 2.4;
    controls.maxDistance = 14;
    controls.target.set(0, 0.2, 0);
    controlsRef.current = controls;

    // 3-point lighting setup
    const hemi = new THREE.HemisphereLight(
      0xffffff,
      lightingPreset === 'dark_observatory' ? 0x1e293b : 0xcbd5e1,
      lightingPreset === 'dark_observatory' ? 0.55 : 0.8
    );
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xffffff, 1.5);
    keyLight.position.set(5, 8, 5);
    if (!softwareDetected) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.bias = -0.0005;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.65);
    rimLight.position.set(-5, 3, -5);
    scene.add(rimLight);

    // Ground receiver plane with clean clearance (y = -1.75)
    const ground = new THREE.Mesh(
      new THREE.CircleGeometry(4.2, 48),
      new THREE.MeshStandardMaterial({
        color: lightingPreset === 'dark_observatory' ? 0x0f172a : 0xe2e8f0,
        roughness: 0.9,
        metalness: 0.05,
      })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -1.75;
    ground.receiveShadow = !softwareDetected;
    scene.add(ground);

    // Build procedural composite 3D group (strictly 3-12+ distinct parts)
    const modelGroup = new THREE.Group();
    const animatedNodes: AnimatedNode[] = [];
    const registerNode = (
      mesh: THREE.Object3D,
      partId: string,
      explodeDir: THREE.Vector3,
      orbit?: { radius: number; speed: number; offset: number; tiltX: number }
    ) => {
      mesh.userData.partId = partId;
      if ((mesh as THREE.Mesh).isMesh && !softwareDetected) {
        mesh.castShadow = true;
        mesh.receiveShadow = true;
      }
      modelGroup.add(mesh);
      animatedNodes.push({
        mesh,
        basePos: mesh.position.clone(),
        explodeDir: explodeDir.clone(),
        orbitRadius: orbit?.radius,
        orbitSpeed: orbit?.speed,
        orbitOffset: orbit?.offset,
        orbitTiltX: orbit?.tiltX,
      });
    };

    const isWireStyle = lightingPreset === 'high_contrast';

    if (selectedModelId === 'carbon_atom') {
      const protonMat = new THREE.MeshStandardMaterial({
        color: 0xef4444,
        roughness: 0.35,
        metalness: 0.15,
        wireframe: isWireStyle,
      });
      const neutronMat = new THREE.MeshStandardMaterial({
        color: 0x64748b,
        roughness: 0.55,
        metalness: 0.2,
        wireframe: isWireStyle,
      });
      const nucleonGeo = new THREE.SphereGeometry(0.18, 20, 16);

      // 6 protons + 6 neutrons clustered symmetrically around origin
      for (let i = 0; i < 12; i++) {
        const isProton = i % 2 === 0;
        const phi = Math.acos(1 - (2 * (i + 0.5)) / 12);
        const theta = Math.PI * (1 + Math.sqrt(5)) * i;
        const r = 0.24;
        const m = new THREE.Mesh(nucleonGeo, isProton ? protonMat : neutronMat);
        m.position.set(
          r * Math.sin(phi) * Math.cos(theta),
          r * Math.cos(phi) + 0.2,
          r * Math.sin(phi) * Math.sin(theta)
        );
        registerNode(
          m,
          isProton ? 'nucleus_protons' : 'nucleus_neutrons',
          m.position.clone().sub(new THREE.Vector3(0, 0.2, 0)).normalize().multiplyScalar(0.8)
        );
      }

      // K-Shell & L-Shell orbital torus rings
      const ringKMat = new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        roughness: 0.3,
        metalness: 0.6,
      });
      const ringK = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.022, 12, 64), ringKMat);
      ringK.position.y = 0.2;
      ringK.rotation.x = Math.PI / 2.2;
      registerNode(ringK, 'shell_k', new THREE.Vector3(0, 0.4, 0));

      const ringL1 = new THREE.Mesh(
        new THREE.TorusGeometry(1.9, 0.024, 12, 72),
        new THREE.MeshStandardMaterial({ color: 0x10b981, roughness: 0.3, metalness: 0.6 })
      );
      ringL1.position.y = 0.2;
      ringL1.rotation.x = Math.PI / 2.7;
      ringL1.rotation.y = Math.PI / 6;
      registerNode(ringL1, 'shell_l', new THREE.Vector3(0, -0.45, 0));

      const eGeo = new THREE.SphereGeometry(0.11, 18, 16);
      const eKMat = new THREE.MeshStandardMaterial({
        color: 0x0ea5e9,
        emissive: 0x0284c7,
        emissiveIntensity: 0.5,
        roughness: 0.2,
      });
      for (let i = 0; i < 2; i++) {
        const e = new THREE.Mesh(eGeo, eKMat);
        e.position.set(1.05, 0.2, 0);
        registerNode(e, 'shell_k', new THREE.Vector3(0, 0.5, 0), {
          radius: 1.05,
          speed: 1.6,
          offset: i * Math.PI,
          tiltX: Math.PI / 2.2 - Math.PI / 2,
        });
      }

      const eLMat = new THREE.MeshStandardMaterial({
        color: 0x10b981,
        emissive: 0x059669,
        emissiveIntensity: 0.55,
        roughness: 0.2,
      });
      for (let i = 0; i < 4; i++) {
        const e = new THREE.Mesh(eGeo, eLMat);
        e.position.set(1.9, 0.2, 0);
        registerNode(e, 'shell_l', new THREE.Vector3(0, -0.5, 0), {
          radius: 1.9,
          speed: 0.95,
          offset: (i * Math.PI) / 2,
          tiltX: 0.35,
        });
      }
    } else if (selectedModelId === 'dna_helix') {
      const steps = 11;
      const radius = 0.95;
      const heightSpan = 2.8;
      const strandPtsA: THREE.Vector3[] = [];
      const strandPtsB: THREE.Vector3[] = [];

      for (let i = 0; i < steps; i++) {
        const frac = i / (steps - 1);
        const angle = frac * Math.PI * 2.1;
        const y = -heightSpan / 2 + 0.25 + frac * heightSpan;
        const pA = new THREE.Vector3(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
        const pB = new THREE.Vector3(-Math.cos(angle) * radius, y, -Math.sin(angle) * radius);
        strandPtsA.push(pA);
        strandPtsB.push(pB);

        const isGC = i % 2 === 0;
        const rungDir = pB.clone().sub(pA);
        const rungLen = rungDir.length();
        const rungGeo = new THREE.CylinderGeometry(0.055, 0.055, rungLen * 0.45, 12);

        const leftRung = new THREE.Mesh(
          rungGeo,
          new THREE.MeshStandardMaterial({
            color: isGC ? 0x10b981 : 0xf59e0b,
            roughness: 0.35,
            wireframe: isWireStyle,
          })
        );
        leftRung.position.copy(pA).lerp(pB, 0.25);
        leftRung.quaternion.setFromUnitVectors(
          new THREE.Vector3(0, 1, 0),
          rungDir.clone().normalize()
        );
        registerNode(
          leftRung,
          isGC ? 'basepair_gc' : 'basepair_at',
          new THREE.Vector3(-Math.cos(angle) * 0.4, 0, -Math.sin(angle) * 0.4)
        );

        const rightRung = new THREE.Mesh(
          rungGeo,
          new THREE.MeshStandardMaterial({
            color: isGC ? 0x059669 : 0xd97706,
            roughness: 0.35,
            wireframe: isWireStyle,
          })
        );
        rightRung.position.copy(pA).lerp(pB, 0.75);
        rightRung.quaternion.setFromUnitVectors(
          new THREE.Vector3(0, 1, 0),
          rungDir.clone().normalize()
        );
        registerNode(
          rightRung,
          isGC ? 'basepair_gc' : 'basepair_at',
          new THREE.Vector3(Math.cos(angle) * 0.4, 0, Math.sin(angle) * 0.4)
        );
      }

      const curveA = new THREE.CatmullRomCurve3(strandPtsA);
      const backboneA = new THREE.Mesh(
        new THREE.TubeGeometry(curveA, 56, 0.09, 12, false),
        new THREE.MeshStandardMaterial({
          color: 0x6366f1,
          roughness: 0.28,
          metalness: 0.2,
          wireframe: isWireStyle,
        })
      );
      registerNode(backboneA, 'backbone_primary', new THREE.Vector3(0.65, 0, 0));

      const curveB = new THREE.CatmullRomCurve3(strandPtsB);
      const backboneB = new THREE.Mesh(
        new THREE.TubeGeometry(curveB, 56, 0.09, 12, false),
        new THREE.MeshStandardMaterial({
          color: 0x0ea5e9,
          roughness: 0.28,
          metalness: 0.2,
          wireframe: isWireStyle,
        })
      );
      registerNode(backboneB, 'backbone_secondary', new THREE.Vector3(-0.65, 0, 0));
    } else if (selectedModelId === 'solar_orrery') {
      const sun = new THREE.Mesh(
        new THREE.SphereGeometry(0.5, 28, 24),
        new THREE.MeshStandardMaterial({
          color: 0xf59e0b,
          emissive: 0xd97706,
          emissiveIntensity: 0.7,
          roughness: 0.25,
          wireframe: isWireStyle,
        })
      );
      sun.position.set(0, 0.2, 0);
      registerNode(sun, 'sun_core', new THREE.Vector3(0, 0.5, 0));

      const planetConfigs = [
        { partId: 'earth_system', radius: 1.25, size: 0.16, color: 0x3b82f6, speed: 1.0, offset: 0.6 },
        { partId: 'mars_orbit', radius: 1.75, size: 0.13, color: 0xef4444, speed: 0.68, offset: 2.3 },
        { partId: 'saturn_rings', radius: 2.45, size: 0.24, color: 0xeab308, speed: 0.36, offset: 4.1, ringed: true },
      ];

      for (const cfg of planetConfigs) {
        const track = new THREE.Mesh(
          new THREE.TorusGeometry(cfg.radius, 0.015, 8, 72),
          new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.6 })
        );
        track.position.y = 0.2;
        track.rotation.x = Math.PI / 2;
        registerNode(track, cfg.partId, new THREE.Vector3(0, -0.35, 0));

        const planetGroup = new THREE.Group();
        const planetMesh = new THREE.Mesh(
          new THREE.SphereGeometry(cfg.size, 22, 18),
          new THREE.MeshStandardMaterial({
            color: cfg.color,
            roughness: 0.45,
            wireframe: isWireStyle,
          })
        );
        planetMesh.userData.partId = cfg.partId;
        planetGroup.add(planetMesh);

        if (cfg.ringed) {
          const ring = new THREE.Mesh(
            new THREE.RingGeometry(0.32, 0.48, 36),
            new THREE.MeshStandardMaterial({
              color: 0xfde68a,
              side: THREE.DoubleSide,
              roughness: 0.5,
            })
          );
          ring.rotation.x = Math.PI / 2.4;
          ring.userData.partId = cfg.partId;
          planetGroup.add(ring);
        }

        planetGroup.position.set(cfg.radius, 0.2, 0);
        registerNode(planetGroup, cfg.partId, new THREE.Vector3(0, 0.45, 0), {
          radius: cfg.radius,
          speed: cfg.speed,
          offset: cfg.offset,
          tiltX: 0,
        });
      }
    } else {
      // Diamond tetrahedral lattice: 1 central carbon + 4 tetrahedral neighbors + 4 covalent struts
      const d = 1.15;
      const centerPos = new THREE.Vector3(0, 0.2, 0);
      const vertexOffsets = [
        new THREE.Vector3(1, 1, 1),
        new THREE.Vector3(1, -1, -1),
        new THREE.Vector3(-1, 1, -1),
        new THREE.Vector3(-1, -1, 1),
      ].map((v) => v.normalize().multiplyScalar(d));

      const coreSphere = new THREE.Mesh(
        new THREE.SphereGeometry(0.28, 24, 20),
        new THREE.MeshStandardMaterial({
          color: 0x0f172a,
          roughness: 0.25,
          metalness: 0.5,
          wireframe: isWireStyle,
        })
      );
      coreSphere.position.copy(centerPos);
      registerNode(coreSphere, 'core_carbon', new THREE.Vector3(0, 0.5, 0));

      const neighborMat = new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        roughness: 0.2,
        metalness: 0.3,
        wireframe: isWireStyle,
      });
      const strutMat = new THREE.MeshStandardMaterial({
        color: 0x94a3b8,
        roughness: 0.4,
        metalness: 0.6,
      });

      for (const offset of vertexOffsets) {
        const atomPos = centerPos.clone().add(offset);
        const atom = new THREE.Mesh(new THREE.SphereGeometry(0.23, 22, 18), neighborMat);
        atom.position.copy(atomPos);
        registerNode(atom, 'neighbor_carbons', offset.clone().normalize().multiplyScalar(0.85));

        const bondLen = offset.length();
        const strut = new THREE.Mesh(
          new THREE.CylinderGeometry(0.06, 0.06, bondLen * 0.85, 14),
          strutMat
        );
        strut.position.copy(centerPos).add(offset.clone().multiplyScalar(0.5));
        strut.quaternion.setFromUnitVectors(
          new THREE.Vector3(0, 1, 0),
          offset.clone().normalize()
        );
        registerNode(strut, 'covalent_struts', offset.clone().normalize().multiplyScalar(0.35));
      }
    }

    scene.add(modelGroup);
    modelGroupRef.current = modelGroup;
    nodesRef.current = animatedNodes;

    // Raycasting on click to inspect composite parts
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const onPointerDown = (ev: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(modelGroup.children, true);
      if (hits.length > 0) {
        const hitObj = hits[0].object;
        const partId = hitObj.userData?.partId || hitObj.parent?.userData?.partId;
        const found = activeModel.parts.find((p) => p.id === partId);
        if (found) setSelectedPart(found);
      }
    };
    renderer.domElement.addEventListener('pointerdown', onPointerDown);

    // Coalesced on-demand rendering + animation loop
    const clock = new THREE.Clock();
    let elapsedSim = 0;
    let rafPending = false;

    const applyFrameTransforms = (dt: number) => {
      if (animatingRef.current) {
        elapsedSim += dt;
        if (selectedModelId === 'dna_helix' || selectedModelId === 'diamond_lattice') {
          modelGroup.rotation.y += dt * 0.42;
        }
      }
      const exp = explodedRef.current;
      for (const n of nodesRef.current) {
        if (n.orbitRadius && n.orbitSpeed !== undefined) {
          const ang = (n.orbitOffset || 0) + elapsedSim * n.orbitSpeed;
          const x = Math.cos(ang) * n.orbitRadius;
          const z = Math.sin(ang) * n.orbitRadius;
          const y = 0.2 + Math.sin(ang) * n.orbitRadius * Math.sin(n.orbitTiltX || 0);
          n.mesh.position.set(x, y, z).addScaledVector(n.explodeDir, exp);
        } else {
          n.mesh.position.copy(n.basePos).addScaledVector(n.explodeDir, exp);
        }
      }
    };

    const requestRender = () => {
      if (rafPending) return;
      rafPending = true;
      requestAnimationFrame(() => {
        rafPending = false;
        applyFrameTransforms(0);
        controls.update();
        renderer.render(scene, camera);
      });
    };
    requestRenderRef.current = requestRender;
    controls.addEventListener('change', requestRender);

    let disposed = false;
    renderer.setAnimationLoop(() => {
      if (disposed) return;
      const dt = Math.min(0.05, clock.getDelta());
      if (animatingRef.current) {
        applyFrameTransforms(dt);
        controls.update();
        renderer.render(scene, camera);
      }
    });

    // Initial deterministic paint
    applyFrameTransforms(0);
    renderer.render(scene, camera);
    setLoadingStage('ready');

    const onResize = () => {
      if (!container) return;
      const w = Math.max(300, container.clientWidth);
      const h = Math.max(320, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    };
    const resizeObserver = new ResizeObserver(onResize);
    resizeObserver.observe(container);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setWebglUnavailableReason('WebGL context interrupted; switched safely to 2D schematic view.');
      setForce2DFallback(true);
      setLoadingStage('fallback_2d');
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);

    return () => {
      disposed = true;
      requestRenderRef.current = null;
      controlsRef.current = null;
      cameraRef.current = null;
      modelGroupRef.current = null;
      renderer.setAnimationLoop(null);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      controls.dispose();
      disposeObject3DTree(scene);
      envTarget.dispose();
      renderer.dispose();
    };
  }, [selectedModelId, lightingPreset, force2DFallback, activeModel]);

  const handleResetView = () => {
    setExplodedFactor(0);
    setIsAnimating(true);
    if (cameraRef.current && controlsRef.current) {
      cameraRef.current.position.set(4.8, 3.3, 5.4);
      controlsRef.current.target.set(0, 0.2, 0);
      controlsRef.current.update();
    }
    if (modelGroupRef.current) {
      modelGroupRef.current.rotation.set(0, 0, 0);
    }
    requestRenderRef.current?.();
  };

  const handleViewportKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const cam = cameraRef.current;
    const grp = modelGroupRef.current;
    if (e.key === 'ArrowLeft' && grp) {
      e.preventDefault();
      grp.rotation.y -= 0.18;
      requestRenderRef.current?.();
    } else if (e.key === 'ArrowRight' && grp) {
      e.preventDefault();
      grp.rotation.y += 0.18;
      requestRenderRef.current?.();
    } else if (e.key === 'ArrowUp' && grp) {
      e.preventDefault();
      grp.rotation.x = Math.max(-0.8, grp.rotation.x - 0.12);
      requestRenderRef.current?.();
    } else if (e.key === 'ArrowDown' && grp) {
      e.preventDefault();
      grp.rotation.x = Math.min(0.8, grp.rotation.x + 0.12);
      requestRenderRef.current?.();
    } else if ((e.key === '+' || e.key === '=') && cam) {
      e.preventDefault();
      cam.position.multiplyScalar(0.9);
      requestRenderRef.current?.();
    } else if (e.key === '-' && cam) {
      e.preventDefault();
      cam.position.multiplyScalar(1.1);
      requestRenderRef.current?.();
    } else if (e.key.toLowerCase() === 'r') {
      e.preventDefault();
      handleResetView();
    } else if (e.key === ' ') {
      e.preventDefault();
      setIsAnimating((a) => !a);
    }
  };

  return (
    <div className="space-y-4">
      {/* Model Selector Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 flex-wrap">
          {MODEL_3D_CATALOG.map((model) => (
            <button
              key={model.id}
              type="button"
              onClick={() => setSelectedModelId(model.id)}
              className={`px-3 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 border ${
                selectedModelId === model.id
                  ? 'bg-teal-600 text-white border-teal-600 shadow-xs'
                  : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-teal-400'
              }`}
            >
              {model.title}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setForce2DFallback((prev) => !prev)}
          className="px-3 py-2 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap shrink-0 flex items-center gap-1.5"
        >
          <Eye className="w-3.5 h-3.5" />
          <span>{force2DFallback ? 'Switch to 3D WebGL View' : 'Use Lightweight 2D Schematic'}</span>
        </button>
      </div>

      {/* Main Two-Zone Layout: Clean Viewport + Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* 3D Canvas Stage */}
        <div className="lg:col-span-8 relative rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden bg-slate-100 dark:bg-slate-950 min-h-[420px] flex flex-col justify-between">
          {webglUnavailableReason && (
            <div className="px-4 py-2 bg-amber-50 dark:bg-amber-950/60 border-b border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-200">
              {webglUnavailableReason}
            </div>
          )}

          {force2DFallback ? (
            <div className="flex-1 flex flex-col items-center justify-center p-6 text-center space-y-4">
              <svg
                viewBox="0 0 360 220"
                className="w-full max-w-md h-52"
                role="img"
                aria-label={`${activeModel.title} accessible schematic`}
              >
                {selectedModelId === 'carbon_atom' && (
                  <g transform="translate(180,110)">
                    <circle r="76" fill="none" stroke="#10b981" strokeWidth="2" strokeDasharray="5 4" />
                    <circle r="44" fill="none" stroke="#38bdf8" strokeWidth="2" />
                    <circle r="16" fill="#ef4444" opacity="0.9" />
                    <text y="4" textAnchor="middle" fill="#ffffff" fontSize="10" fontWeight="bold">6p 6n</text>
                    {[0, 180].map((deg) => (
                      <circle
                        key={`k_${deg}`}
                        cx={Math.cos((deg * Math.PI) / 180) * 44}
                        cy={Math.sin((deg * Math.PI) / 180) * 44}
                        r="5"
                        fill="#0ea5e9"
                      />
                    ))}
                    {[0, 90, 180, 270].map((deg) => (
                      <circle
                        key={`l_${deg}`}
                        cx={Math.cos((deg * Math.PI) / 180) * 76}
                        cy={Math.sin((deg * Math.PI) / 180) * 76}
                        r="5.5"
                        fill="#10b981"
                      />
                    ))}
                  </g>
                )}
                {selectedModelId === 'dna_helix' && (
                  <g>
                    {Array.from({ length: 8 }, (_, idx) => {
                      const x = 45 + idx * 38;
                      const offset = Math.sin(idx * 0.9) * 38;
                      return (
                        <g key={idx}>
                          <line x1={x} y1={110 - offset} x2={x} y2={110 + offset} stroke={idx % 2 === 0 ? '#10b981' : '#f59e0b'} strokeWidth="4" />
                          <circle cx={x} cy={110 - offset} r="6" fill="#6366f1" />
                          <circle cx={x} cy={110 + offset} r="6" fill="#0ea5e9" />
                        </g>
                      );
                    })}
                  </g>
                )}
                {selectedModelId === 'solar_orrery' && (
                  <g transform="translate(180,110)">
                    <circle r="16" fill="#f59e0b" />
                    {[38, 62, 92].map((r, idx) => (
                      <g key={r}>
                        <circle r={r} fill="none" stroke="#94a3b8" strokeWidth="1.5" strokeDasharray="3 3" />
                        <circle cx={r} cy={0} r={idx === 2 ? 8 : 5} fill={idx === 0 ? '#3b82f6' : idx === 1 ? '#ef4444' : '#eab308'} />
                      </g>
                    ))}
                  </g>
                )}
                {selectedModelId === 'diamond_lattice' && (
                  <g transform="translate(180,110)">
                    {[
                      [-65, -45],
                      [65, -45],
                      [-55, 55],
                      [55, 55],
                    ].map(([x, y], idx) => (
                      <g key={idx}>
                        <line x1={0} y1={0} x2={x} y2={y} stroke="#94a3b8" strokeWidth="3.5" />
                        <circle cx={x} cy={y} r="13" fill="#38bdf8" />
                      </g>
                    ))}
                    <circle cx={0} cy={0} r="16" fill="#0f172a" />
                  </g>
                )}
              </svg>
              <p className="text-xs text-slate-600 dark:text-slate-300 max-w-md">
                {activeModel.recommendedFallbackSummary}
              </p>
            </div>
          ) : (
            <div
              ref={containerRef}
              tabIndex={0}
              onKeyDown={handleViewportKeyDown}
              className="w-full h-[380px] sm:h-[430px] cursor-grab active:cursor-grabbing focus:outline-none focus:ring-2 focus:ring-teal-500"
              aria-label={`Interactive 3D viewport for ${activeModel.title}. Use Arrow keys to rotate, plus or minus to zoom, Space to pause, R to reset.`}
            />
          )}

          {/* Collapsible Bottom Control Dock (Solid surface, no backdrop-blur over WebGL) */}
          <div className="bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 px-4 py-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                <Atom className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
                <span className="font-semibold text-slate-900 dark:text-white">{activeModel.title}</span>
                <span className="text-[11px] text-slate-500">
                  · {loadingStage === 'initializing' ? 'Initializing WebGL scene...' : loadingStage === 'fallback_2d' ? '2D Schematic' : '3D Scene Ready'}
                </span>
                {isSoftwareGl && !force2DFallback && (
                  <span className="text-[11px] text-amber-600 dark:text-amber-400">
                    · Software WebGL Adaptive Mode
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => setDockOpen((o) => !o)}
                className="px-2.5 py-1 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer flex items-center gap-1"
              >
                <span>{dockOpen ? 'Hide Controls' : 'Show Controls'}</span>
                {dockOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
              </button>
            </div>

            {dockOpen && (
              <div className="mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-4 text-xs">
                <button
                  type="button"
                  onClick={() => setIsAnimating((a) => !a)}
                  className="px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-semibold cursor-pointer flex items-center gap-1.5 whitespace-nowrap"
                >
                  {isAnimating ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  <span>{isAnimating ? 'Pause Motion' : 'Resume Motion'}</span>
                </button>

                <label className="flex items-center gap-2 text-slate-700 dark:text-slate-300 font-medium">
                  <Layers className="w-3.5 h-3.5 text-slate-500" />
                  <span>Explode View:</span>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={explodedFactor}
                    onChange={(e) => setExplodedFactor(Number(e.target.value))}
                    className="w-24 accent-teal-600"
                    aria-label="Exploded view separation"
                  />
                  <span className="font-mono tabular-nums w-9 text-right">
                    {Math.round(explodedFactor * 100)}%
                  </span>
                </label>

                <label className="flex items-center gap-2 text-slate-700 dark:text-slate-300 font-medium">
                  <Sun className="w-3.5 h-3.5 text-slate-500" />
                  <span>Lighting:</span>
                  <select
                    value={lightingPreset}
                    onChange={(e) => setLightingPreset(e.target.value as Model3DLightingPreset)}
                    className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
                  >
                    <option value="studio_clean">Studio Light</option>
                    <option value="dark_observatory">Dark Observatory</option>
                    <option value="high_contrast">High-Contrast Wireframe</option>
                  </select>
                </label>

                <button
                  type="button"
                  onClick={handleResetView}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer flex items-center gap-1"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Structural Part Inspector + Accessible Data Table Alternative */}
        <div className="lg:col-span-4 rounded-2xl p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div className="space-y-1">
              <div className="text-xs font-semibold text-teal-600 dark:text-teal-400">
                {activeModel.discipline} · Arrow keys rotate
              </div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                {activeModel.title}
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                {activeModel.subtitle}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowDataTable((t) => !t)}
              className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-300 shrink-0 cursor-pointer"
            >
              {showDataTable ? 'Card View' : 'Table View'}
            </button>
          </div>

          {showDataTable ? (
            <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl">
              <table className="w-full text-xs text-left" aria-label={`${activeModel.title} structural parts`}>
                <thead className="bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                  <tr>
                    <th className="px-2.5 py-2">Component</th>
                    <th className="px-2.5 py-2">Role</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {activeModel.parts.map((part) => (
                    <tr key={part.id}>
                      <td className="px-2.5 py-2 font-semibold text-slate-900 dark:text-white">{part.label}</td>
                      <td className="px-2.5 py-2 text-slate-600 dark:text-slate-300">{part.role} — {part.detail}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="space-y-2">
              {activeModel.parts.map((part) => {
                const isSelected = selectedPart?.id === part.id;
                return (
                  <button
                    key={part.id}
                    type="button"
                    onClick={() => setSelectedPart(part)}
                    className={`w-full text-left p-3 rounded-xl border transition-colors cursor-pointer ${
                      isSelected
                        ? 'border-teal-500 bg-teal-50/70 dark:bg-teal-950/40'
                        : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-3 h-3 rounded-full shrink-0 border border-black/15"
                          style={{ backgroundColor: part.colorHex }}
                        />
                        <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                          {part.label}
                        </span>
                      </div>
                      <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 shrink-0">
                        {part.role}
                      </span>
                    </div>
                    {isSelected && (
                      <p className="mt-2 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                        {part.detail}
                      </p>
                    )}
                  </button>
                );
              })}
            </div>
          )}

          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-300 leading-relaxed flex gap-2">
            <Info className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0 mt-0.5" />
            <div>
              <strong>Core Principle:</strong> {activeModel.keyPrinciple}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
