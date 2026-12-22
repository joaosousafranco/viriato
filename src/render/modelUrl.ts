/** Where a model lives: each civilization keeps its models in its own folder under the site's base. */
export const modelUrl = (base: string, art: string, name: string): string => `${base}${art}/${name}.glb`;

/** Rome's folder, where every model is. */
export const ROME_ART = 'models';

/** The folders to look in for a model, best first: the civilization's own, then Rome's (to be tinted) while it has none. */
export const fallbackFolders = (art: string): string[] => [...new Set([art, ROME_ART])];
export const fallbackChain = (art: string, name: string): string[] => fallbackFolders(art).map((folder) => `${folder}/${name}`);
