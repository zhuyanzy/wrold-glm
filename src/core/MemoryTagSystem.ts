export interface MemoryTag {
  id: string;
  name: string;
  category: TagCategory;
  weight: number;
  associations: string[];
  metadata: Record<string, any>;
}

export enum TagCategory {
  ENVIRONMENT = 'environment',
  EMOTION = 'emotion',
  OBJECT = 'object',
  ATMOSPHERE = 'atmosphere',
  STYLE = 'style',
}

export class MemoryTagSystem {
  private tags: Map<string, MemoryTag> = new Map();
  private activeTags: Set<string> = new Set();
  private tagHistory: Array<{ tagId: string; timestamp: number; feedback: number }> = [];

  constructor() {
    this.initializeMockData();
  }

  private initializeMockData(): void {
    const mockTags: MemoryTag[] = [
      {
        id: 'forest',
        name: '森林',
        category: TagCategory.ENVIRONMENT,
        weight: 1.0,
        associations: ['trees', 'nature', 'green'],
        metadata: { color: '#228B22', density: 0.7 },
      },
      {
        id: 'mountain',
        name: '山脉',
        category: TagCategory.ENVIRONMENT,
        weight: 1.0,
        associations: ['peaks', 'rocks', 'snow'],
        metadata: { color: '#696969', height: 1.5 },
      },
      {
        id: 'ocean',
        name: '海洋',
        category: TagCategory.ENVIRONMENT,
        weight: 1.0,
        associations: ['water', 'waves', 'blue'],
        metadata: { color: '#006994', depth: 2.0 },
      },
      {
        id: 'desert',
        name: '沙漠',
        category: TagCategory.ENVIRONMENT,
        weight: 1.0,
        associations: ['sand', 'dunes', 'hot'],
        metadata: { color: '#EDC9AF', temperature: 1.5 },
      },
      {
        id: 'peaceful',
        name: '宁静',
        category: TagCategory.EMOTION,
        weight: 1.0,
        associations: ['calm', 'serene', 'quiet'],
        metadata: { intensity: 0.8 },
      },
      {
        id: 'mysterious',
        name: '神秘',
        category: TagCategory.EMOTION,
        weight: 1.0,
        associations: ['fog', 'unknown', 'ancient'],
        metadata: { intensity: 1.2 },
      },
      {
        id: 'castle',
        name: '城堡',
        category: TagCategory.OBJECT,
        weight: 1.0,
        associations: ['medieval', 'stone', 'towers'],
        metadata: { scale: 1.5 },
      },
      {
        id: 'ruins',
        name: '废墟',
        category: TagCategory.OBJECT,
        weight: 1.0,
        associations: ['ancient', 'broken', 'history'],
        metadata: { decay: 0.6 },
      },
      {
        id: 'foggy',
        name: '雾气',
        category: TagCategory.ATMOSPHERE,
        weight: 1.0,
        associations: ['mist', 'obscure', 'ethereal'],
        metadata: { density: 0.8 },
      },
      {
        id: 'sunset',
        name: '日落',
        category: TagCategory.ATMOSPHERE,
        weight: 1.0,
        associations: ['orange', 'evening', 'warm'],
        metadata: { timeOfDay: 0.8 },
      },
      {
        id: 'fantasy',
        name: '奇幻',
        category: TagCategory.STYLE,
        weight: 1.0,
        associations: ['magical', 'ethereal', 'vibrant'],
        metadata: { saturation: 1.3 },
      },
      {
        id: 'scifi',
        name: '科幻',
        category: TagCategory.STYLE,
        weight: 1.0,
        associations: ['futuristic', 'neon', 'tech'],
        metadata: { glow: 1.5 },
      },
    ];

    mockTags.forEach(tag => {
      this.tags.set(tag.id, tag);
    });
  }

  getAllTags(): MemoryTag[] {
    return Array.from(this.tags.values());
  }

  getTagsByCategory(category: TagCategory): MemoryTag[] {
    return Array.from(this.tags.values()).filter(tag => tag.category === category);
  }

  getActiveTags(): MemoryTag[] {
    return Array.from(this.activeTags).map(id => this.tags.get(id)!).filter(Boolean);
  }

  toggleTag(tagId: string): void {
    if (this.activeTags.has(tagId)) {
      this.activeTags.delete(tagId);
    } else {
      this.activeTags.add(tagId);
    }
  }

  activateTag(tagId: string): void {
    if (this.tags.has(tagId)) {
      this.activeTags.add(tagId);
    }
  }

  deactivateTag(tagId: string): void {
    this.activeTags.delete(tagId);
  }

  recordFeedback(tagId: string, feedback: number): void {
    this.tagHistory.push({
      tagId,
      timestamp: Date.now(),
      feedback,
    });

    const tag = this.tags.get(tagId);
    if (tag) {
      tag.weight = Math.max(0.1, Math.min(2.0, tag.weight + feedback * 0.1));
    }
  }

  getTagWeights(): Map<string, number> {
    const weights = new Map<string, number>();
    this.tags.forEach((tag, id) => {
      weights.set(id, tag.weight);
    });
    return weights;
  }

  getActiveTagVector(): number[] {
    const vector: number[] = [];
    this.tags.forEach((tag, id) => {
      vector.push(this.activeTags.has(id) ? tag.weight : 0);
    });
    return vector;
  }

  getRelatedTags(tagId: string): MemoryTag[] {
    const tag = this.tags.get(tagId);
    if (!tag) return [];

    return Array.from(this.tags.values()).filter(t => 
      t.id !== tagId && tag.associations.some(assoc => 
        t.associations.includes(assoc)
      )
    );
  }

  suggestTags(): MemoryTag[] {
    const activeTags = this.getActiveTags();
    if (activeTags.length === 0) return [];

    const suggestions: Map<string, number> = new Map();
    
    activeTags.forEach(tag => {
      const related = this.getRelatedTags(tag.id);
      related.forEach(r => {
        if (!this.activeTags.has(r.id)) {
          const current = suggestions.get(r.id) || 0;
          suggestions.set(r.id, current + r.weight);
        }
      });
    });

    return Array.from(suggestions.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([id]) => this.tags.get(id)!)
      .filter(Boolean);
  }
}
