import { ImageResponse } from 'next/og';

export const size = {
  width: 1200,
  height: 630,
};

export const contentType = 'image/png';

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '72px 80px',
          backgroundColor: '#F7FAF7',
          color: '#0B3B3C',
          fontFamily: 'Inter, sans-serif',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          <div
            style={{
              width: '48px',
              height: '48px',
              borderRadius: '12px',
              backgroundColor: '#0B3B3C',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#F7FAF7',
              fontSize: '26px',
              fontWeight: 700,
            }}
          >
            N
          </div>
          <span style={{ fontSize: '30px', fontWeight: 700, letterSpacing: '-0.035em' }}>
            NutriScan
          </span>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', maxWidth: '880px' }}>
          <div
            style={{
              fontSize: '68px',
              fontWeight: 700,
              lineHeight: 1.08,
              letterSpacing: '-0.035em',
              color: '#0B3B3C',
            }}
          >
            Scan any food label. Know what is inside.
          </div>
          <div style={{ fontSize: '28px', color: '#1E4A48', lineHeight: 1.4 }}>
            Deterministic 0–100 safety scoring, allergen alerts, and plain-English ingredient breakdowns. Your photo is never stored.
          </div>
        </div>

        <div style={{ display: 'flex', gap: '14px' }}>
          <span
            style={{
              padding: '12px 24px',
              borderRadius: '9999px',
              backgroundColor: '#C7421D',
              color: '#F7FAF7',
              fontSize: '20px',
              fontWeight: 600,
            }}
          >
            Privacy-First Label Scanner
          </span>
          <span
            style={{
              padding: '12px 24px',
              borderRadius: '9999px',
              backgroundColor: '#F3E9D2',
              color: '#0B3B3C',
              fontSize: '20px',
              fontWeight: 600,
            }}
          >
            FDA Major 9 Allergens
          </span>
        </div>
      </div>
    ),
    { ...size }
  );
}
