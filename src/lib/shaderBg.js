// Subtle light-mode WebGPU shader backdrop using `shaders/js` with automatic CSS fallback
export async function mountLightShader(canvasEl) {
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
            colorA: '#ffffff',
            colorB: '#e0f2fe',
            colorSpace: 'oklab',
            speed: 0.25,
          },
          children: [],
        },
        {
          type: 'SimplexNoise',
          props: {
            scale: 2.5,
            speed: 0.15,
            opacity: 0.06,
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
