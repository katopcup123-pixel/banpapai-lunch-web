// Live 3D Voxel World Background powered by `/shaders` (`shaders/js` WebGPU)
// Renders the sunlit 3D Minecraft voxel world via ImageTexture + volumetric Godrays + interactive FloatingParticles.
export async function mountVoxelSky(canvasEl) {
  if (!canvasEl || typeof navigator === 'undefined' || !navigator.gpu) return null;
  try {
    const mod = await import('shaders/js');
    const createShader = mod.createShader || mod.default?.createShader;
    if (typeof createShader !== 'function') return null;
    const bgUrl = new URL('./bg-voxel-world.jpg', window.location.href).href;
    return createShader(canvasEl, {
      components: [
        {
          type: 'ImageTexture',
          props: {
            url: bgUrl,
            objectFit: 'cover',
          },
          children: [],
        },
        {
          type: 'Godrays',
          props: {
            opacity: 0.28,
            blendMode: 'screen',
          },
          children: [],
        },
        {
          type: 'FloatingParticles',
          props: {
            opacity: 0.48,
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
