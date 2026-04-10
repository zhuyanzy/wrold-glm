import { MemoryTag } from './MemoryTagSystem';

export interface WorldSeed {
  id: string;
  hash: string;
  tagVector: number[];
  parameters: SeedParameters;
  generation: number;
  parentSeedId?: string;
  createdAt: number;
  feedback: number;
}

export interface SeedParameters {
  complexity: number;
  density: number;
  colorfulness: number;
  terrainScale: number;
  objectDensity: number;
  atmosphereIntensity: number;
  colorPalette: string[];
  noiseScale: number;
  noiseOctaves: number;
}

export class WorldSeedEngine {
  private seeds: Map<string, WorldSeed> = new Map();
  private currentSeed: WorldSeed | null = null;
  private seedHistory: WorldSeed[] = [];
  private readonly maxHistorySize = 20;

  generateSeedFromTags(activeTags: MemoryTag[], customParams?: Partial<SeedParameters>): WorldSeed {
    const tagVector = this.createTagVector(activeTags);
    const hash = this.generateHash(tagVector);
    
    const baseParams = this.extractParametersFromTags(activeTags);
    const parameters: SeedParameters = {
      ...baseParams,
      ...customParams,
    };

    const seed: WorldSeed = {
      id: this.generateId(),
      hash,
      tagVector,
      parameters,
      generation: 0,
      createdAt: Date.now(),
      feedback: 0,
    };

    this.seeds.set(seed.id, seed);
    this.currentSeed = seed;
    this.addToHistory(seed);

    return seed;
  }

  evolveSeed(parentSeed: WorldSeed, mutationRate: number = 0.2): WorldSeed {
    const mutatedParams = this.mutateParameters(parentSeed.parameters, mutationRate);
    const mutatedVector = this.mutateVector(parentSeed.tagVector, mutationRate);
    const hash = this.generateHash(mutatedVector);

    const evolvedSeed: WorldSeed = {
      id: this.generateId(),
      hash,
      tagVector: mutatedVector,
      parameters: mutatedParams,
      generation: parentSeed.generation + 1,
      parentSeedId: parentSeed.id,
      createdAt: Date.now(),
      feedback: 0,
    };

    this.seeds.set(evolvedSeed.id, evolvedSeed);
    this.currentSeed = evolvedSeed;
    this.addToHistory(evolvedSeed);

    return evolvedSeed;
  }

  applyFeedback(seed: WorldSeed, feedback: number): WorldSeed {
    seed.feedback += feedback;
    
    const feedbackInfluence = feedback * 0.1;
    const numericKeys: (keyof SeedParameters)[] = [
      'complexity', 'density', 'colorfulness', 'terrainScale',
      'objectDensity', 'atmosphereIntensity', 'noiseScale', 'noiseOctaves'
    ];
    
    numericKeys.forEach(k => {
      const currentValue = seed.parameters[k] as number;
      seed.parameters[k] = Math.max(0, Math.min(2, 
        currentValue + feedbackInfluence * (Math.random() - 0.5)
      )) as any;
    });

    return seed;
  }

  getCurrentSeed(): WorldSeed | null {
    return this.currentSeed;
  }

  getSeedHistory(): WorldSeed[] {
    return [...this.seedHistory];
  }

  getSeedById(id: string): WorldSeed | undefined {
    return this.seeds.get(id);
  }

  private createTagVector(tags: MemoryTag[]): number[] {
    const vector = new Array(12).fill(0);
    tags.forEach(tag => {
      const index = this.getTagIndex(tag.id);
      if (index >= 0 && index < vector.length) {
        vector[index] = tag.weight;
      }
    });
    return vector;
  }

  private getTagIndex(tagId: string): number {
    const tagOrder = [
      'forest', 'mountain', 'ocean', 'desert',
      'peaceful', 'mysterious', 'castle', 'ruins',
      'foggy', 'sunset', 'fantasy', 'scifi'
    ];
    return tagOrder.indexOf(tagId);
  }

  private generateHash(vector: number[]): string {
    const vectorStr = vector.map(v => v.toFixed(3)).join(',');
    let hash = 0;
    for (let i = 0; i < vectorStr.length; i++) {
      const char = vectorStr.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash;
    }
    return Math.abs(hash).toString(16).padStart(8, '0');
  }

  private extractParametersFromTags(tags: MemoryTag[]): SeedParameters {
    const params: SeedParameters = {
      complexity: 0.5,
      density: 0.5,
      colorfulness: 0.5,
      terrainScale: 1.0,
      objectDensity: 0.5,
      atmosphereIntensity: 0.5,
      colorPalette: [],
      noiseScale: 1.0,
      noiseOctaves: 4,
    };

    if (tags.length === 0) {
      params.colorPalette = ['#4A90E2', '#7ED321', '#F5A623'];
      return params;
    }

    tags.forEach(tag => {
      const metadata = tag.metadata;
      
      if (metadata.density) {
        params.density = (params.density + metadata.density) / 2;
      }
      if (metadata.height) {
        params.terrainScale = (params.terrainScale + metadata.height) / 2;
      }
      if (metadata.intensity) {
        params.atmosphereIntensity = (params.atmosphereIntensity + metadata.intensity) / 2;
      }
      if (metadata.saturation) {
        params.colorfulness = Math.min(1, params.colorfulness * metadata.saturation);
      }
      if (metadata.color) {
        params.colorPalette.push(metadata.color);
      }
    });

    if (params.colorPalette.length === 0) {
      params.colorPalette = this.generateColorPalette(tags);
    }

    return params;
  }

  private generateColorPalette(tags: MemoryTag[]): string[] {
    const palette: string[] = [];
    const colorMap: Record<string, string[]> = {
      'forest': ['#228B22', '#2E8B57', '#90EE90'],
      'mountain': ['#696969', '#A9A9A9', '#D3D3D3'],
      'ocean': ['#006994', '#40E0D0', '#4682B4'],
      'desert': ['#EDC9AF', '#F4A460', '#DEB887'],
      'peaceful': ['#E6F3FF', '#B0E0E6', '#ADD8E6'],
      'mysterious': ['#4B0082', '#8B008B', '#483D8B'],
      'fantasy': ['#FF69B4', '#DA70D6', '#BA55D3'],
      'scifi': ['#00FFFF', '#00CED1', '#20B2AA'],
    };

    tags.forEach(tag => {
      if (colorMap[tag.id]) {
        palette.push(...colorMap[tag.id]);
      }
    });

    if (palette.length === 0) {
      palette.push('#4A90E2', '#7ED321', '#F5A623');
    }

    return [...new Set(palette)].slice(0, 5);
  }

  private mutateParameters(params: SeedParameters, mutationRate: number): SeedParameters {
    const mutated: SeedParameters = { ...params };
    
    const numericKeys: (keyof SeedParameters)[] = [
      'complexity', 'density', 'colorfulness', 'terrainScale',
      'objectDensity', 'atmosphereIntensity', 'noiseScale', 'noiseOctaves'
    ];
    
    numericKeys.forEach(k => {
      const currentValue = mutated[k] as number;
      const mutation = (Math.random() - 0.5) * 2 * mutationRate;
      mutated[k] = Math.max(0, Math.min(2, currentValue + mutation)) as any;
    });

    if (Math.random() < mutationRate) {
      mutated.colorPalette = mutated.colorPalette.map(color => 
        this.mutateColor(color, mutationRate)
      );
    }

    return mutated;
  }

  private mutateColor(color: string, mutationRate: number): string {
    const hex = color.replace('#', '');
    const r = parseInt(hex.substr(0, 2), 16);
    const g = parseInt(hex.substr(2, 2), 16);
    const b = parseInt(hex.substr(4, 2), 16);

    const mutate = (value: number) => {
      const mutation = Math.floor((Math.random() - 0.5) * 2 * 255 * mutationRate);
      return Math.max(0, Math.min(255, value + mutation));
    };

    const newR = mutate(r).toString(16).padStart(2, '0');
    const newG = mutate(g).toString(16).padStart(2, '0');
    const newB = mutate(b).toString(16).padStart(2, '0');

    return `#${newR}${newG}${newB}`;
  }

  private mutateVector(vector: number[], mutationRate: number): number[] {
    return vector.map(v => {
      if (Math.random() < mutationRate) {
        const mutation = (Math.random() - 0.5) * 2 * mutationRate;
        return Math.max(0, Math.min(2, v + mutation));
      }
      return v;
    });
  }

  private generateId(): string {
    return `seed_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  private addToHistory(seed: WorldSeed): void {
    this.seedHistory.unshift(seed);
    if (this.seedHistory.length > this.maxHistorySize) {
      const removed = this.seedHistory.pop();
      if (removed) {
        this.seeds.delete(removed.id);
      }
    }
  }

  combineSeeds(seeds: WorldSeed[], weights?: number[]): WorldSeed {
    if (seeds.length === 0) {
      throw new Error('Cannot combine empty seeds array');
    }

    const normalizedWeights = weights || seeds.map(() => 1 / seeds.length);
    
    const combinedVector = seeds[0].tagVector.map((_, index) => {
      return seeds.reduce((sum, seed, i) => {
        return sum + seed.tagVector[index] * normalizedWeights[i];
      }, 0);
    });

    const combinedParams: SeedParameters = {
      complexity: 0,
      density: 0,
      colorfulness: 0,
      terrainScale: 0,
      objectDensity: 0,
      atmosphereIntensity: 0,
      colorPalette: [],
      noiseScale: 0,
      noiseOctaves: 0,
    };

    const numericKeys: (keyof SeedParameters)[] = [
      'complexity', 'density', 'colorfulness', 'terrainScale',
      'objectDensity', 'atmosphereIntensity', 'noiseScale', 'noiseOctaves'
    ];
    
    numericKeys.forEach(k => {
      combinedParams[k] = seeds.reduce((sum, seed, i) => {
        return sum + (seed.parameters[k] as number) * normalizedWeights[i];
      }, 0) as any;
    });

    const allColors = seeds.flatMap(s => s.parameters.colorPalette);
    combinedParams.colorPalette = [...new Set(allColors)].slice(0, 5);

    const hash = this.generateHash(combinedVector);
    const combinedSeed: WorldSeed = {
      id: this.generateId(),
      hash,
      tagVector: combinedVector,
      parameters: combinedParams,
      generation: Math.max(...seeds.map(s => s.generation)) + 1,
      parentSeedId: seeds[0].id,
      createdAt: Date.now(),
      feedback: 0,
    };

    this.seeds.set(combinedSeed.id, combinedSeed);
    this.currentSeed = combinedSeed;
    this.addToHistory(combinedSeed);

    return combinedSeed;
  }
}
