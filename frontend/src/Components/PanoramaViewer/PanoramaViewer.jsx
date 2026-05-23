import {
  Suspense,
  useRef,
  useState,
  useEffect,
  useCallback,
  useMemo,
  forwardRef,
  useImperativeHandle,
} from "react";

import { Canvas, useThree } from "@react-three/fiber";
import { OrbitControls, useTexture } from "@react-three/drei";

import * as THREE from "three";

import { useParams } from "react-router-dom";

const AUTO_PLAY_SPEED = 0.5;
const RESUME_DELAY_MS = 2500;

// MODE CONFIG
const MODE_CONFIG = {
  Morning: {
    label: "Morning",
  },

  Afternoon: {
    label: "Afternoon",
  },

  Evening: {
    label: "Evening",
  },

  Night: {
    label: "Night",
  },
};

// PANORAMA SPHERE
function PanoramaSphere({ url }) {
  const texture = useTexture(url);

  const { gl } = useThree();

  texture.colorSpace = THREE.SRGBColorSpace;

  texture.anisotropy = gl.capabilities.getMaxAnisotropy();

  return (
    <mesh scale={[-1, 1, 1]}>
      <sphereGeometry args={[500, 60, 40]} />

      <meshBasicMaterial
        map={texture}
        side={THREE.BackSide}
        toneMapped={false}
      />
    </mesh>
  );
}

// SCENE
function Scene({
  autoRotate,
  url,
  resetRef,
  lastInteractionRef,
  setAutoRotate,
}) {
  const controlsRef = useRef();

  const { camera, gl } = useThree();

  // ZOOM CONTROL
  useEffect(() => {
    const handleWheel = (e) => {
      e.preventDefault();

      lastInteractionRef.current = Date.now();

      setAutoRotate(false);

      camera.fov += e.deltaY * 0.03;

      camera.fov = Math.max(30, Math.min(100, camera.fov));

      camera.updateProjectionMatrix();
    };

    gl.domElement.addEventListener("wheel", handleWheel, {
      passive: false,
    });

    return () => {
      gl.domElement.removeEventListener("wheel", handleWheel);
    };
  }, [camera, gl, lastInteractionRef, setAutoRotate]);

  // RESET CAMERA
  useEffect(() => {
    resetRef.current = () => {
      camera.position.set(0, 0, 0.1);

      camera.fov = 75;

      camera.updateProjectionMatrix();

      if (controlsRef.current) {
        controlsRef.current.target.set(0, 0, 0);

        controlsRef.current.reset();

        controlsRef.current.update();
      }
    };
  }, [camera, resetRef]);

  // RESET ON IMAGE CHANGE
  useEffect(() => {
    if (resetRef.current) {
      resetRef.current();
    }
  }, [url, resetRef]);

  return (
    <>
      <PanoramaSphere url={url} />

      <OrbitControls
        ref={controlsRef}
        autoRotate={autoRotate}
        autoRotateSpeed={AUTO_PLAY_SPEED}
        enableZoom={false}
        rotateSpeed={-0.5}
        enablePan={false}
        onStart={() => {
          lastInteractionRef.current = Date.now();

          setAutoRotate(false);
        }}
        onEnd={() => {
          lastInteractionRef.current = Date.now();
        }}
      />
    </>
  );
}

// MAIN COMPONENT
const PanoramaViewer = forwardRef(function PanoramaViewer(props, ref) {
  const { projectId, index } = useParams();

  // STATES
  const [images, setImages] = useState([]);

  const [viewMode, setViewMode] = useState("");

  const [loading, setLoading] = useState(true);

  const [error, setError] = useState(null);

  const [autoRotate, setAutoRotate] = useState(true);

  // REFS
  const containerRef = useRef(null);

  const lastInteractionRef = useRef(Date.now());

  const isPointerDownRef = useRef(false);

  const autoRotateRef = useRef(autoRotate);

  const sceneResetRef = useRef(() => {});

  // FETCH IMAGES
  useEffect(() => {
    if (!projectId || index === undefined) return;

    fetchImages();
  }, [projectId, index]);

  const fetchImages = async () => {
    try {
      setLoading(true);

      setError(null);

      const response = await fetch(
        `http://localhost:5500/v1/api/images/viewer/${projectId}/${index}`,
      );

      const result = await response.json();

      const imgs = result?.data?.images || result?.images || [];

      setImages(imgs);

      if (imgs.length > 0) {
        setViewMode(imgs[0]?.day_night_type || "Morning");
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  // AVAILABLE MODES
  const availableModes = useMemo(() => {
    const seen = new Set();

    return images
      .filter((img) => img.day_night_enable === 1 && img.day_night_type)
      .filter((img) => {
        if (seen.has(img.day_night_type)) {
          return false;
        }

        seen.add(img.day_night_type);

        return true;
      })
      .map((img) => img.day_night_type);
  }, [images]);

  // CURRENT IMAGE
  const currentImage = useMemo(() => {
    return images.find((img) => img.day_night_type === viewMode) || images[0];
  }, [images, viewMode]);

  // AUTO ROTATE REF
  useEffect(() => {
    autoRotateRef.current = autoRotate;
  }, [autoRotate]);

  // EXPOSE RESET
  useImperativeHandle(
    ref,
    () => ({
      resetPosition: () => {
        sceneResetRef.current?.();

        setAutoRotate(true);

        lastInteractionRef.current = Date.now();

        autoRotateRef.current = true;
      },
    }),
    [],
  );

  // POINTER DOWN
  const handlePointerDown = useCallback(() => {
    isPointerDownRef.current = true;

    lastInteractionRef.current = Date.now();

    setAutoRotate(false);
  }, []);

  // POINTER UP
  const handlePointerUp = useCallback(() => {
    isPointerDownRef.current = false;

    lastInteractionRef.current = Date.now();
  }, []);

  // AUTO RESUME ROTATE
  useEffect(() => {
    const interval = setInterval(() => {
      if (isPointerDownRef.current) return;

      const elapsed = Date.now() - lastInteractionRef.current;

      if (elapsed > RESUME_DELAY_MS && !autoRotateRef.current) {
        setAutoRotate(true);
      }
    }, 100);

    return () => clearInterval(interval);
  }, []);

  // POINTER EVENTS
  useEffect(() => {
    const el = containerRef.current;

    if (!el) return;

    el.addEventListener("pointerdown", handlePointerDown);

    el.addEventListener("pointerup", handlePointerUp);

    el.addEventListener("pointerleave", handlePointerUp);

    return () => {
      el.removeEventListener("pointerdown", handlePointerDown);

      el.removeEventListener("pointerup", handlePointerUp);

      el.removeEventListener("pointerleave", handlePointerUp);
    };
  }, [handlePointerDown, handlePointerUp]);

  // LOADING
  if (loading) {
    return (
      <div
        style={{
          width: "100%",
          height: "100vh",
          display: "flex",
          justifyContent: "center",
          alignItems: "center",
          fontSize: "22px",
          fontWeight: "600",
        }}
      >
        Loading Panorama...
      </div>
    );
  }

  // ERROR
  if (error) {
    return (
      <div
        style={{
          width: "100%",
          height: "100vh",
          display: "flex",
          justifyContent: "center",
          alignItems: "center",
          color: "red",
          fontSize: "20px",
        }}
      >
        Error: {error}
      </div>
    );
  }

  // NO IMAGE
  if (!currentImage?.image_url) {
    return (
      <div
        style={{
          width: "100%",
          height: "100vh",
          display: "flex",
          justifyContent: "center",
          alignItems: "center",
        }}
      >
        No Panorama Found
      </div>
    );
  }

  return (
    <div
      className="panorama-viewer"
      style={{
        position: "relative",
        width: "100%",
        height: "100vh",
      }}
    >
      {/* RIGHT SIDE MODE BUTTONS */}
      {availableModes.length > 1 && (
        <div
          style={{
            position: "absolute",
            right: "20px",
            top: "50%",
            transform: "translateY(-50%)",
            zIndex: 1000,
            display: "flex",
            flexDirection: "column",
            gap: "14px",
          }}
        >
          {availableModes.map((mode) => {
            const cfg = MODE_CONFIG[mode] || {
              label: mode,
            };

            const isActive = viewMode === mode;

            return (
              <button
                key={mode}
                onClick={() => setViewMode(mode)}
                style={{
                  padding: "14px 22px",

                  border: "none",

                  borderRadius: "14px",

                  cursor: "pointer",

                  fontSize: "15px",

                  fontWeight: "600",

                  color: "#fff",

                  minWidth: "170px",

                  display: "flex",

                  alignItems: "center",

                  justifyContent: "center",

                  background: isActive
                    ? "linear-gradient(135deg, #e73e3f 0%, #c62828)"
                    : "rgba(0,0,0,0.55)",

                  backdropFilter: "blur(10px)",

                  boxShadow: isActive
                    ? "0 6px 20px rgba(231, 62, 63, 0.5)"
                    : "0 4px 12px rgba(0,0,0,0.25)",

                  transition: "all 0.3s ease",
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.transform = "translateX(-6px)";
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.transform = "translateX(0px)";
                }}
              >
                {cfg.label}
              </button>
            );
          })}
        </div>
      )}

      {/* CANVAS */}
      <div
        ref={containerRef}
        className="canvas-container"
        style={{
          width: "100%",
          height: "100vh",
        }}
      >
        <Canvas
          key={currentImage?.image_url}
          dpr={window.devicePixelRatio}
          camera={{
            position: [0, 0, 0.1],
            fov: 75,
          }}
        >
          <Suspense fallback={null}>
            <Scene
              autoRotate={autoRotate}
              url={currentImage?.image_url}
              resetRef={sceneResetRef}
              lastInteractionRef={lastInteractionRef}
              setAutoRotate={setAutoRotate}
            />
          </Suspense>
        </Canvas>
      </div>
    </div>
  );
});

export default PanoramaViewer;
