import React, { useState } from 'react';
import ChessScene3D from './components/ChessScene3D';
import GameHUD from './components/GameHUD';
import WelcomeOverlay from './components/WelcomeOverlay';
import { useGameStore } from './store/useGameStore';

function App() {
  const [hasStarted, setHasStarted] = useState(false);
  const setHandTrackingEnabled = useGameStore((s) => s.setHandTrackingEnabled);
  const setCameraPreset = useGameStore((s) => s.setCameraPreset);

  const handleStart = (withHandTracking: boolean) => {
    setHasStarted(true);
    setCameraPreset('white');
    if (withHandTracking) {
      setHandTrackingEnabled(true);
    }
  };

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#070a12] text-white select-none">
      {/* Persistent 3D WebGL Chessboard (runs in cinematic orbit behind WelcomeOverlay) */}
      <ChessScene3D attractMode={!hasStarted} />

      {!hasStarted ? <WelcomeOverlay onStart={handleStart} /> : <GameHUD />}
    </div>
  );
}

export default App;
