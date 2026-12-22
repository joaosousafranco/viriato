/** Where a model lives: each civilization keeps its models in its own folder under the site's base. */
export const modelUrl = (base: string, art: string, name: string): string => `${base}${art}/${name}.glb`;
