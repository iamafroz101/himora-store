
import React, { Suspense } from "react";
import { Canvas } from "@react-three/fiber";
import {
  OrbitControls,
  Environment,
  ContactShadows,
  useGLTF,
  Html,
  Center
} from "@react-three/drei";

function AvatarModel({ url, scale = 1 }) {
  const { scene } = useGLTF(url);

  return (
    <Center>
      <primitive object={scene} scale={scale} />
    </Center>
  );
}

function Loading() {
  return (
    <Html center>
      <div className="model-loading">LOADING HIMORA MODEL...</div>
    </Html>
  );
}

function ModelError() {
  return (
    <Html center>
      <div className="model-loading">
        MODEL COULD NOT BE LOADED
      </div>
    </Html>
  );
}

class ModelBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { failed: false };
  }

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (this.state.failed) return <ModelError />;
    return this.props.children;
  }
}

export default function Clothing3D({
  modelUrl,
  modelScale = 1
}) {
  if (!modelUrl) {
    return (
      <div className="model-placeholder">
        <div className="placeholder-symbol">H</div>
        <h3>HIMORA 3D FITTING STUDIO</h3>
        <p>
          A 3D avatar model wearing this garment will appear here
          once its GLB model is connected.
        </p>
      </div>
    );
  }

  return (
    <div className="clothing-3d">
      <Canvas
        shadows
        camera={{ position: [0, 1.2, 4.5], fov: 38 }}
        dpr={[1, 1.75]}
      >
        <color attach="background" args={["#141414"]} />

        <ambientLight intensity={1.2} />

        <directionalLight
          position={[4, 6, 5]}
          intensity={2.2}
          castShadow
          shadow-mapSize-width={1024}
          shadow-mapSize-height={1024}
        />

        <directionalLight
          position={[-4, 3, -4]}
          intensity={1.2}
        />

        <Suspense fallback={<Loading />}>
          <ModelBoundary>
            <AvatarModel
              url={modelUrl}
              scale={Number(modelScale) || 1}
            />
          </ModelBoundary>

          <Environment preset="studio" />

          <ContactShadows
            position={[0, -1.1, 0]}
            opacity={0.45}
            scale={5}
            blur={2}
            far={3}
          />
        </Suspense>

        <OrbitControls
          makeDefault
          target={[0, 1, 0]}
          enablePan={false}
          enableRotate
          enableZoom
          minDistance={2}
          maxDistance={8}
          minPolarAngle={0.25}
          maxPolarAngle={Math.PI - 0.25}
          autoRotate
          autoRotateSpeed={0.8}
        />
      </Canvas>

      <div className="model-label">
        360° VIRTUAL FITTING · DRAG TO ROTATE · SCROLL TO ZOOM
      </div>
    </div>
  );
}
