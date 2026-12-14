'use client';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: '100vh',
          display: 'grid',
          placeItems: 'center',
          background: '#F4F7F5',
          color: '#0C1B2A',
          fontFamily: 'system-ui, sans-serif',
          padding: '24px',
        }}
      >
        <main style={{ maxWidth: '32rem', border: '1px solid rgba(12,27,42,.15)', background: '#fff', padding: '28px' }}>
          <p style={{ margin: 0, fontSize: '11px', letterSpacing: '.18em', textTransform: 'uppercase', color: '#5B6B7A' }}>
            Carry Me / Recovery
          </p>
          <h1 style={{ margin: '12px 0 0', fontSize: '24px' }}>The dispatch desk hit a problem</h1>
          <p style={{ fontSize: '14px', lineHeight: 1.6, color: '#44515E' }}>
            {error.message || 'Unexpected application error'}
          </p>
          <button
            type="button"
            onClick={reset}
            style={{ marginTop: '16px', background: '#B83A2E', color: '#fff', border: 0, padding: '10px 16px', fontWeight: 600, cursor: 'pointer' }}
          >
            Try again
          </button>
        </main>
      </body>
    </html>
  );
}
