// Live macOS Sequoia / Sonoma luminous aurora wallpaper powered by `shaders/js` (WebGPU)
// Falls back seamlessly to the animated CSS mesh aurora when WebGPU is unavailable.
export async function mountMacWallpaper(canvasEl) {
  if (!canvasEl || typeof navigator === 'undefined' || !navigator.gpu) return null;
  try {
    const mod = await import('shaders/js');
    const createShader = mod.createShader || mod.default?.createShader;
    if (typeof createShader !== 'function') return null;
    return createShader(canvasEl, {
      components: [
        {
          type: 'MeshGradient',
          props: {
            colorA: '#1d4ed8',
            colorB: '#c084fc',
            colorSpace: 'oklab',
            speed: 0.22,
          },
          children: [],
        },
        {
          type: 'Aurora',
          props: {
            colorA: '#38bdf8',
            colorB: '#fb7185',
            speed: 0.16,
            opacity: 0.58,
            blendMode: 'screen',
          },
          children: [],
        },
        {
          type: 'Aurora',
          props: {
            colorA: '#fbbf24',
            colorB: '#6366f1',
            speed: 0.11,
            opacity: 0.34,
            blendMode: 'overlay',
          },
          children: [],
        },
        {
          type: 'SimplexNoise',
          props: {
            scale: 2.6,
            speed: 0.08,
            opacity: 0.04,
            blendMode: 'softLight',
          },
          children: [],
        },
      ],
    });
  } catch {
    return null;
  }
}
