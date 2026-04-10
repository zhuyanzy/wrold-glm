import { SeedParameters } from '../core/WorldSeedEngine';
import { createNoise2D } from 'simplex-noise';
import alea from 'alea';

export interface TerrainData {
  heightMap: number[][];
  normalMap: number[][];
  colorMap: string[][];
  features: TerrainFeature[];
}

export interface TerrainFeature {
  type: 'tree' | 'rock' | 'building' | 'water' | 'crystal';
  position: [number, number, number];
  scale: number;
  rotation: number;
  color: string;
}

export interface GeneratedEnvironment {
  terrain: TerrainData;
  atmosphere: AtmosphereSettings;
  lighting: LightingSettings;
  objects: ObjectPlacement[];
}

export interface AtmosphereSettings {
  fogDensity: number;
  fogColor: string;
  skyColor: string;
  ambientIntensity: number;
}

export interface LightingSettings {
  sunPosition: [number, number, number];
  sunColor: string;
  sunIntensity: number;
  shadowIntensity: number;
}

export interface ObjectPlacement {
  type: string;
  position: [number, number, number];
  rotation: [number, number, number];
  scale: [number, number, number];
  color: string;
  metadata: Record<string, any>;
}

export class ProceduralGenerator {
  private noise2D: ReturnType<typeof createNoise2D>;
  private seed: number;

  constructor(seed?: number) {
    this.seed = seed || Date.now();
    const prng = alea(this.seed.toString());
    this.noise2D = createNoise2D(prng);
  }

  generateEnvironment(params: SeedParameters): GeneratedEnvironment {
    console.log('开始生成环境，参数:', params);
    
    const terrain = this.generateTerrain(params);
    console.log('地形生成完成，高度图大小:', terrain.heightMap.length);
    
    const atmosphere = this.generateAtmosphere(params);
    const lighting = this.generateLighting(params);
    const objects = this.generateObjects(params, terrain);
    console.log('物体生成完成，数量:', objects.length);

    const environment = {
      terrain,
      atmosphere,
      lighting,
      objects,
    };
    
    console.log('环境生成完成');
    return environment;
  }

  private generateTerrain(params: SeedParameters): TerrainData {
    const size = 64;
    const heightMap: number[][] = [];
    const normalMap: number[][] = [];
    const colorMap: string[][] = [];

    for (let x = 0; x < size; x++) {
      heightMap[x] = [];
      normalMap[x] = [];
      colorMap[x] = [];
      
      for (let z = 0; z < size; z++) {
        const height = this.generateHeight(x, z, params);
        heightMap[x][z] = height;
        
        const normal = this.calculateNormal(x, z, heightMap, params);
        normalMap[x][z] = normal;
        
        const color = this.getTerrainColor(height, params);
        colorMap[x][z] = color;
      }
    }

    const features = this.generateTerrainFeatures(heightMap, params);

    return {
      heightMap,
      normalMap,
      colorMap,
      features,
    };
  }

  private generateHeight(x: number, z: number, params: SeedParameters): number {
    const scale = params.noiseScale * 0.05;
    const octaves = Math.floor(params.noiseOctaves);
    
    let height = 0;
    let amplitude = 1;
    let frequency = scale;
    let maxValue = 0;

    for (let i = 0; i < octaves; i++) {
      height += this.noise2D(x * frequency, z * frequency) * amplitude;
      maxValue += amplitude;
      amplitude *= 0.5;
      frequency *= 2;
    }

    height = height / maxValue;
    
    height = Math.pow(Math.abs(height), 1 / params.complexity) * Math.sign(height);
    
    height = height * params.terrainScale;

    return height;
  }

  private calculateNormal(x: number, z: number, heightMap: number[][], _params: SeedParameters): number {
    const left = x > 0 ? heightMap[x - 1]?.[z] || 0 : 0;
    const right = x < heightMap.length - 1 ? heightMap[x + 1]?.[z] || 0 : 0;
    const up = z > 0 ? heightMap[x]?.[z - 1] || 0 : 0;
    const down = z < (heightMap[x]?.length || 0) - 1 ? heightMap[x]?.[z + 1] || 0 : 0;

    const dx = right - left;
    const dz = down - up;
    
    return Math.atan2(dz, dx);
  }

  private getTerrainColor(height: number, params: SeedParameters): string {
    const palette = params.colorPalette;
    const normalizedHeight = (height + 1) / 2;
    
    const colorIndex = Math.floor(normalizedHeight * (palette.length - 1));
    const baseColor = palette[Math.min(colorIndex, palette.length - 1)] || '#4A90E2';
    
    const saturation = 0.5 + params.colorfulness * 0.5;
    const lightness = 0.3 + normalizedHeight * 0.4;
    
    return this.adjustColor(baseColor, saturation, lightness);
  }

  private adjustColor(hexColor: string, saturation: number, lightness: number): string {
    const hex = hexColor.replace('#', '');
    const r = parseInt(hex.substr(0, 2), 16) / 255;
    const g = parseInt(hex.substr(2, 2), 16) / 255;
    const b = parseInt(hex.substr(4, 2), 16) / 255;

    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    let h = 0;
    let s = 0;
    const l = (max + min) / 2;

    if (max !== min) {
      const d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      
      switch (max) {
        case r:
          h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
          break;
        case g:
          h = ((b - r) / d + 2) / 6;
          break;
        case b:
          h = ((r - g) / d + 4) / 6;
          break;
      }
    }

    s = Math.min(1, s * saturation);
    const adjustedL = l * lightness;

    const hue2rgb = (p: number, q: number, t: number) => {
      if (t < 0) t += 1;
      if (t > 1) t -= 1;
      if (t < 1/6) return p + (q - p) * 6 * t;
      if (t < 1/2) return q;
      if (t < 2/3) return p + (q - p) * (2/3 - t) * 6;
      return p;
    };

    const q = adjustedL < 0.5 ? adjustedL * (1 + s) : adjustedL + s - adjustedL * s;
    const p = 2 * adjustedL - q;
    
    const newR = Math.round(hue2rgb(p, q, h + 1/3) * 255);
    const newG = Math.round(hue2rgb(p, q, h) * 255);
    const newB = Math.round(hue2rgb(p, q, h - 1/3) * 255);

    return `#${newR.toString(16).padStart(2, '0')}${newG.toString(16).padStart(2, '0')}${newB.toString(16).padStart(2, '0')}`;
  }

  private generateTerrainFeatures(heightMap: number[][], params: SeedParameters): TerrainFeature[] {
    const features: TerrainFeature[] = [];
    const size = heightMap.length;
    const featureCount = Math.floor(params.objectDensity * 100);

    for (let i = 0; i < featureCount; i++) {
      const x = Math.floor(Math.random() * size);
      const z = Math.floor(Math.random() * size);
      const height = heightMap[x]?.[z] || 0;

      if (height > -0.3 && height < 0.7) {
        const feature: TerrainFeature = {
          type: this.selectFeatureType(height, params),
          position: [x - size/2, height * 10, z - size/2],
          scale: 0.5 + Math.random() * params.terrainScale,
          rotation: Math.random() * Math.PI * 2,
          color: params.colorPalette[Math.floor(Math.random() * params.colorPalette.length)] || '#228B22',
        };
        features.push(feature);
      }
    }

    return features;
  }

  private selectFeatureType(_height: number, params: SeedParameters): TerrainFeature['type'] {
    const types: TerrainFeature['type'][] = ['tree', 'rock', 'crystal'];
    const weights = [
      0.4 + params.density * 0.3,
      0.3 + (1 - params.density) * 0.2,
      0.1 + params.colorfulness * 0.2,
    ];

    const random = Math.random();
    let cumulative = 0;
    
    for (let i = 0; i < types.length; i++) {
      cumulative += weights[i];
      if (random < cumulative) {
        return types[i];
      }
    }
    
    return 'tree';
  }

  private generateAtmosphere(params: SeedParameters): AtmosphereSettings {
    const fogDensity = params.atmosphereIntensity * 0.02;
    const fogColor = params.colorPalette[0] || '#E6F3FF';
    const skyColor = params.colorPalette[1] || '#87CEEB';

    return {
      fogDensity,
      fogColor,
      skyColor,
      ambientIntensity: 0.5 + params.atmosphereIntensity * 0.3,
    };
  }

  private generateLighting(params: SeedParameters): LightingSettings {
    const angle = Math.random() * Math.PI * 2;
    const elevation = 0.3 + Math.random() * 0.5;

    return {
      sunPosition: [
        Math.cos(angle) * elevation,
        Math.sin(elevation) * 2,
        Math.sin(angle) * elevation,
      ],
      sunColor: params.colorPalette[2] || '#FFD700',
      sunIntensity: 0.8 + params.colorfulness * 0.4,
      shadowIntensity: 0.3 + (1 - params.atmosphereIntensity) * 0.3,
    };
  }

  private generateObjects(params: SeedParameters, terrain: TerrainData): ObjectPlacement[] {
    const objects: ObjectPlacement[] = [];
    const objectCount = Math.floor(params.objectDensity * 20);

    for (let i = 0; i < objectCount; i++) {
      const x = (Math.random() - 0.5) * 50;
      const z = (Math.random() - 0.5) * 50;
      
      const heightMapX = Math.floor((x + 32) * terrain.heightMap.length / 64);
      const heightMapZ = Math.floor((z + 32) * terrain.heightMap.length / 64);
      const y = terrain.heightMap[heightMapX]?.[heightMapZ] || 0;

      const object: ObjectPlacement = {
        type: this.selectObjectType(params),
        position: [x, y * 10, z],
        rotation: [
          Math.random() * 0.2,
          Math.random() * Math.PI * 2,
          Math.random() * 0.2,
        ],
        scale: [
          0.5 + Math.random() * params.terrainScale,
          0.5 + Math.random() * params.terrainScale,
          0.5 + Math.random() * params.terrainScale,
        ],
        color: params.colorPalette[Math.floor(Math.random() * params.colorPalette.length)] || '#8B4513',
        metadata: {
          glow: params.colorfulness > 0.7 ? Math.random() : 0,
          animated: Math.random() > 0.7,
        },
      };
      objects.push(object);
    }

    return objects;
  }

  private selectObjectType(params: SeedParameters): string {
    const types = ['crystal', 'pillar', 'arch', 'platform', 'monolith'];
    const weights = [
      params.colorfulness,
      params.terrainScale,
      params.complexity,
      params.density,
      params.atmosphereIntensity,
    ];

    const totalWeight = weights.reduce((a, b) => a + b, 0);
    const normalizedWeights = weights.map(w => w / totalWeight);

    const random = Math.random();
    let cumulative = 0;
    
    for (let i = 0; i < types.length; i++) {
      cumulative += normalizedWeights[i];
      if (random < cumulative) {
        return types[i];
      }
    }
    
    return types[0];
  }

  applyDiffusionStep(environment: GeneratedEnvironment, step: number): GeneratedEnvironment {
    const diffusionStrength = 0.1 * Math.exp(-step * 0.1);
    
    const newHeightMap = environment.terrain.heightMap.map((row, x) =>
      row.map((height, z) => {
        const neighbors = this.getNeighborHeights(environment.terrain.heightMap, x, z);
        const average = neighbors.reduce((a, b) => a + b, 0) / neighbors.length;
        return height + (average - height) * diffusionStrength;
      })
    );

    return {
      ...environment,
      terrain: {
        ...environment.terrain,
        heightMap: newHeightMap,
      },
    };
  }

  private getNeighborHeights(heightMap: number[][], x: number, z: number): number[] {
    const neighbors: number[] = [];
    const size = heightMap.length;

    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        if (dx === 0 && dz === 0) continue;
        const nx = x + dx;
        const nz = z + dz;
        if (nx >= 0 && nx < size && nz >= 0 && nz < size) {
          neighbors.push(heightMap[nx][nz]);
        }
      }
    }

    return neighbors;
  }

  applyGANStyleTransfer(environment: GeneratedEnvironment, styleParams: Partial<SeedParameters>): GeneratedEnvironment {
    const styleStrength = 0.3;

    const newColorMap = environment.terrain.colorMap.map(row =>
      row.map(color => {
        if (styleParams.colorPalette && styleParams.colorPalette.length > 0) {
          const styleColor = styleParams.colorPalette[Math.floor(Math.random() * styleParams.colorPalette.length)];
          return this.blendColors(color, styleColor, styleStrength);
        }
        return color;
      })
    );

    const newAtmosphere: AtmosphereSettings = {
      ...environment.atmosphere,
      fogDensity: styleParams.atmosphereIntensity !== undefined
        ? environment.atmosphere.fogDensity + (styleParams.atmosphereIntensity * 0.02 - environment.atmosphere.fogDensity) * styleStrength
        : environment.atmosphere.fogDensity,
      ambientIntensity: styleParams.atmosphereIntensity !== undefined
        ? environment.atmosphere.ambientIntensity + ((0.5 + styleParams.atmosphereIntensity * 0.3) - environment.atmosphere.ambientIntensity) * styleStrength
        : environment.atmosphere.ambientIntensity,
    };

    return {
      ...environment,
      terrain: {
        ...environment.terrain,
        colorMap: newColorMap,
      },
      atmosphere: newAtmosphere,
    };
  }

  private blendColors(color1: string, color2: string, ratio: number): string {
    const hex1 = color1.replace('#', '');
    const hex2 = color2.replace('#', '');
    
    const r1 = parseInt(hex1.substr(0, 2), 16);
    const g1 = parseInt(hex1.substr(2, 2), 16);
    const b1 = parseInt(hex1.substr(4, 2), 16);
    
    const r2 = parseInt(hex2.substr(0, 2), 16);
    const g2 = parseInt(hex2.substr(2, 2), 16);
    const b2 = parseInt(hex2.substr(4, 2), 16);

    const r = Math.round(r1 + (r2 - r1) * ratio);
    const g = Math.round(g1 + (g2 - g1) * ratio);
    const b = Math.round(b1 + (b2 - b1) * ratio);

    return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
  }
}
