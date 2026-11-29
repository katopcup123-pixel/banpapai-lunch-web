// Sunny voxel-sky ambient shader powered by `shaders/js` (WebGPU) with instant CSS sky fallback
export async function mountVoxelSky(canvasEl) {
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
            colorA: '#a7d8ff',
            colorB: '#f5e6d3',
            colorSpace: 'oklab',
            speed: 0.14,
          },
          children: [],
        },
        {
          type: 'Aurora',
          props: {
            colorA: '#ffffff',
            colorB: '#bae6fd',
            speed: 0.10,
            opacity: 0.45,
            blendMode: 'screen',
          },
          children: [],
        },
      ],
    });
  } catch {
    return null;
  }
}
