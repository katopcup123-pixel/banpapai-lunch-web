// Live macOS-style ambient wallpaper powered by `shaders/js` (WebGPU) with instant CSS fallback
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
            colorA: '#dbeafe',
            colorB: '#fde68a',
            colorSpace: 'oklab',
            speed: 0.16,
          },
          children: [],
        },
        {
          type: 'Aurora',
          props: {
            colorA: '#93c5fd',
            colorB: '#c4b5fd',
            speed: 0.12,
            opacity: 0.42,
            blendMode: 'screen',
          },
          children: [],
        },
        {
          type: 'SimplexNoise',
          props: {
            scale: 2.2,
            speed: 0.08,
            opacity: 0.05,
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
