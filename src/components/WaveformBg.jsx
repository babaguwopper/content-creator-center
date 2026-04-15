import React from 'react';

export default function WaveformBg({ bars = 12, color }) {
  return (
    <div
      className="waveform-bg"
      aria-hidden="true"
      style={color ? { '--accent-400': color } : undefined}
    >
      {Array.from({ length: bars }).map((_, i) => (
        <div key={i} className="waveform-bg__bar" />
      ))}
    </div>
  );
}
