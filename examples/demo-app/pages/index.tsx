import React from 'react';

// Note: #2a65ed duplicates --color-primary as a hardcoded literal.
const accent = '#2a65ed';

export default function Dashboard() {
  return (
    <main style={{ color: accent, padding: '8px 16px' }}>
      <h1 className="text-2xl">Dashboard</h1>
      <p className="muted">Some muted helper text.</p>
    </main>
  );
}
