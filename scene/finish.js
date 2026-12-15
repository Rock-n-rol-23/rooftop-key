// Optional close-up material finish for the five meshes in props.glb.
// Only one shader variant, with a draw-constant branch per kind. No additional light or texture.
export function finishProp(name, material) {
  const part = ['A', 'Leaves', 'B', 'C', 'K'].indexOf(name);
  if (part < 0 || !material?.isMeshStandardMaterial) return material;
  material.customProgramCacheKey = () => 'rk-porcelain-v24';
  material.onBeforeCompile = shader => {
    shader.uniforms.rkPart = { value: part };
    shader.vertexShader = 'varying vec3 rkPoint;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\n rkPoint = position;');
    shader.fragmentShader = 'varying vec3 rkPoint;\nuniform int rkPart;\n' + shader.fragmentShader.replace(
      '#include <emissivemap_fragment>', `
      #include <emissivemap_fragment>
      vec3 rkEye = normalize(vViewPosition);
      float rkRim = pow(1.0 - clamp(dot(normal, rkEye), 0.0, 1.0), 2.8);
      if (rkPart == 0) {
        // Coarse, dry clay below a smoother band of amber glaze.
        bool rkGlaze = (diffuseColor.g > 0.32 || rkPoint.y > -0.17);
        if (!rkGlaze) {
          vec3 q = fract(rkPoint * 31.7);
          q += dot(q, q.yzx + 33.33);
          float speck = fract((q.x + q.y) * q.z);
          float weight = 1.0 - smoothstep(0.012, 0.03, length(fwidth(rkPoint)));
          diffuseColor.rgb *= 1.0 + weight * (speck - 0.5) * 0.082;
        }
        roughnessFactor = rkGlaze ? 0.29 : 0.59;
      } else if (rkPart == 1) {
        // Approximate light transmission at the thinner tips of the leaves.
        float thin = smoothstep(-0.02, 0.42, rkPoint.y);
        float back = max(0.0, dot(normal, vec3(0.62, 0.73, -0.30)));
        totalEmissiveRadiance += vec3(0.24, 0.33, 0.058) * (0.25 + 0.75 * thin) * (rkRim + 0.45 * back);
      } else if (rkPart == 2) {
        // Shallow tilted platter. Direction of the highlight follows the local groove tangent.
        vec2 uvDisk = rkPoint.xy - vec2(0.005, 0.056);
        float radiusDisk = length(uvDisk);
        float planeZ = 0.019 + 0.146 * uvDisk.x - 0.075 * uvDisk.y;
        float onDisk = (1.0 - smoothstep(0.010,0.023,abs(rkPoint.z - planeZ)))
                     * smoothstep(0.166,0.18,radiusDisk) * (1.0 - smoothstep(0.425,0.44,radiusDisk));
        vec2 radial = uvDisk / max(0.0001, radiusDisk);
        vec2 lightAxis = normalize(vec2(-0.82,0.69) + rkEye.xy * 0.52 + normal.xy * 0.31);
        float lobe = pow(abs(dot(radial,lightAxis)), 29.0);
        float pitch = 420.0 * radiusDisk;
        float grooves = 0.8 + 0.2 * cos(pitch) * (1.0 - smoothstep(1.0,3.0,fwidth(pitch)));
        vec3 iridescence = mix(vec3(0.08,0.116,0.29), vec3(0.25,0.18,0.124), radial.y * 0.5 + 0.5);
        totalEmissiveRadiance += iridescence * grooves * lobe * onDisk;
        bool jacket = rkPoint.y < -0.075 && rkPoint.z > 0.065;
        if (jacket) metalnessFactor = 0.06;
        roughnessFactor = mix(jacket ? 0.68 : 0.32, 0.245, onDisk);
      } else if (rkPart == 3) {
        float folded = smoothstep(0.12,0.55,diffuseColor.g);
        roughnessFactor = mix(0.53, 0.355, folded);
        totalEmissiveRadiance += vec3(0.105,0.025,0.008) * rkRim;
      } else {
        bool jewel = diffuseColor.b > diffuseColor.r;
        if (jewel) {
          metalnessFactor = 0.28;
          roughnessFactor = 0.17;
          totalEmissiveRadiance += diffuseColor.rgb * 0.23;
        } else {
          totalEmissiveRadiance += diffuseColor.rgb * (0.145 + 0.29 * rkRim);
        }
      }`);
  };
  return material;
}
