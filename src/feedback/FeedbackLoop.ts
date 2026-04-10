import { MemoryTagSystem } from '../core/MemoryTagSystem';
import { WorldSeedEngine, WorldSeed, SeedParameters } from '../core/WorldSeedEngine';
import { ProceduralGenerator } from '../generation/ProceduralGenerator';

export interface FeedbackData {
  seedId: string;
  type: 'like' | 'dislike' | 'neutral';
  activeTags: string[];
  parameters: SeedParameters;
  timestamp: number;
  userActions: UserAction[];
}

export interface UserAction {
  type: 'tag_toggle' | 'parameter_change' | 'seed_evolve' | 'seed_generate';
  data: Record<string, any>;
  timestamp: number;
}

export interface LearningModel {
  tagPreferences: Map<string, number>;
  parameterPreferences: Map<string, number>;
  styleVector: number[];
}

export class FeedbackLoop {
  private memorySystem: MemoryTagSystem;
  private seedEngine: WorldSeedEngine;
  private feedbackHistory: FeedbackData[] = [];
  private learningModel: LearningModel;
  private currentActions: UserAction[] = [];
  private readonly maxHistorySize = 100;

  constructor(
    memorySystem: MemoryTagSystem,
    seedEngine: WorldSeedEngine,
    _generator: ProceduralGenerator
  ) {
    this.memorySystem = memorySystem;
    this.seedEngine = seedEngine;
    
    this.learningModel = {
      tagPreferences: new Map(),
      parameterPreferences: new Map(),
      styleVector: new Array(12).fill(0.5),
    };
  }

  recordAction(action: UserAction): void {
    this.currentActions.push(action);
  }

  submitFeedback(type: FeedbackData['type']): FeedbackData {
    const currentSeed = this.seedEngine.getCurrentSeed();
    if (!currentSeed) {
      throw new Error('No current seed to provide feedback for');
    }

    const feedback: FeedbackData = {
      seedId: currentSeed.id,
      type,
      activeTags: this.memorySystem.getActiveTags().map(t => t.id),
      parameters: { ...currentSeed.parameters },
      timestamp: Date.now(),
      userActions: [...this.currentActions],
    };

    this.feedbackHistory.push(feedback);
    if (this.feedbackHistory.length > this.maxHistorySize) {
      this.feedbackHistory.shift();
    }

    this.processFeedback(feedback);
    this.currentActions = [];

    return feedback;
  }

  private processFeedback(feedback: FeedbackData): void {
    const feedbackValue = feedback.type === 'like' ? 1 : feedback.type === 'dislike' ? -1 : 0;

    feedback.activeTags.forEach(tagId => {
      this.memorySystem.recordFeedback(tagId, feedbackValue);
    });

    const currentPref = this.learningModel.tagPreferences.get(feedback.seedId) || 0;
    this.learningModel.tagPreferences.set(
      feedback.seedId,
      currentPref + feedbackValue
    );

    this.updateParameterPreferences(feedback, feedbackValue);
    this.updateStyleVector(feedback, feedbackValue);

    const currentSeed = this.seedEngine.getCurrentSeed();
    if (currentSeed) {
      this.seedEngine.applyFeedback(currentSeed, feedbackValue);
    }
  }

  private updateParameterPreferences(feedback: FeedbackData, feedbackValue: number): void {
    Object.entries(feedback.parameters).forEach(([key, value]) => {
      if (typeof value === 'number') {
        const currentPref = this.learningModel.parameterPreferences.get(key) || 0.5;
        const adjustment = feedbackValue * 0.05 * (value - currentPref);
        const newPref = Math.max(0, Math.min(1, currentPref + adjustment));
        this.learningModel.parameterPreferences.set(key, newPref);
      }
    });
  }

  private updateStyleVector(feedback: FeedbackData, feedbackValue: number): void {
    const seed = this.seedEngine.getSeedById(feedback.seedId);
    if (!seed) return;

    const learningRate = 0.1;
    seed.tagVector.forEach((value, index) => {
      const currentStyle = this.learningModel.styleVector[index] || 0;
      const adjustment = feedbackValue * learningRate * (value - currentStyle);
      this.learningModel.styleVector[index] = Math.max(0, Math.min(1, currentStyle + adjustment));
    });
  }

  generatePersonalizedSeed(): WorldSeed {
    const preferredTags = this.getPreferredTags();
    const preferredParams = this.getPreferredParameters();

    const activeTags = preferredTags
      .slice(0, 3)
      .map(([tagId]) => this.memorySystem.getAllTags().find(t => t.id === tagId))
      .filter(Boolean) as any[];

    const seed = this.seedEngine.generateSeedFromTags(activeTags, preferredParams);

    return seed;
  }

  private getPreferredTags(): Array<[string, number]> {
    return Array.from(this.learningModel.tagPreferences.entries())
      .sort((a, b) => b[1] - a[1]);
  }

  private getPreferredParameters(): Partial<WorldSeed['parameters']> {
    const params: Partial<WorldSeed['parameters']> = {};
    
    this.learningModel.parameterPreferences.forEach((value, key) => {
      (params as any)[key] = value;
    });

    return params;
  }

  suggestNextAction(): { type: string; data: Record<string, any> } | null {
    const recentFeedback = this.feedbackHistory.slice(-5);
    if (recentFeedback.length < 3) {
      return {
        type: 'generate_new',
        data: { reason: 'Need more feedback to make suggestions' },
      };
    }

    const likeCount = recentFeedback.filter(f => f.type === 'like').length;
    const dislikeCount = recentFeedback.filter(f => f.type === 'dislike').length;

    if (likeCount > dislikeCount) {
      const currentSeed = this.seedEngine.getCurrentSeed();
      if (currentSeed) {
        return {
          type: 'evolve_seed',
          data: {
            reason: 'You seem to like recent worlds. Try evolving!',
            seedId: currentSeed.id,
          },
        };
      }
    } else if (dislikeCount > likeCount) {
      return {
        type: 'change_tags',
        data: {
          reason: 'Recent worlds not matching your preference. Try different tags.',
          suggestedTags: this.getPreferredTags().slice(0, 3).map(([id]) => id),
        },
      };
    }

    return {
      type: 'explore',
      data: {
        reason: 'Try exploring different combinations!',
        suggestedParams: this.getPreferredParameters(),
      },
    };
  }

  getFeedbackHistory(): FeedbackData[] {
    return [...this.feedbackHistory];
  }

  getLearningModel(): LearningModel {
    return {
      tagPreferences: new Map(this.learningModel.tagPreferences),
      parameterPreferences: new Map(this.learningModel.parameterPreferences),
      styleVector: [...this.learningModel.styleVector],
    };
  }

  analyzePatterns(): {
    mostLikedTags: string[];
    mostDislikedTags: string[];
    preferredComplexity: number;
    preferredDensity: number;
    preferredColorfulness: number;
  } {
    const likedFeedback = this.feedbackHistory.filter(f => f.type === 'like');
    const dislikedFeedback = this.feedbackHistory.filter(f => f.type === 'dislike');

    const tagLikes = new Map<string, number>();
    const tagDislikes = new Map<string, number>();

    likedFeedback.forEach(f => {
      f.activeTags.forEach(tagId => {
        tagLikes.set(tagId, (tagLikes.get(tagId) || 0) + 1);
      });
    });

    dislikedFeedback.forEach(f => {
      f.activeTags.forEach(tagId => {
        tagDislikes.set(tagId, (tagDislikes.get(tagId) || 0) + 1);
      });
    });

    const mostLikedTags = Array.from(tagLikes.entries())
      .filter(([id]) => (tagDislikes.get(id) || 0) < (tagLikes.get(id) || 0))
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([id]) => id);

    const mostDislikedTags = Array.from(tagDislikes.entries())
      .filter(([id]) => (tagLikes.get(id) || 0) < (tagDislikes.get(id) || 0))
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([id]) => id);

    const avgComplexity = this.calculateAverageParameter(likedFeedback, 'complexity');
    const avgDensity = this.calculateAverageParameter(likedFeedback, 'density');
    const avgColorfulness = this.calculateAverageParameter(likedFeedback, 'colorfulness');

    return {
      mostLikedTags,
      mostDislikedTags,
      preferredComplexity: avgComplexity,
      preferredDensity: avgDensity,
      preferredColorfulness: avgColorfulness,
    };
  }

  private calculateAverageParameter(feedback: FeedbackData[], param: keyof SeedParameters): number {
    const values = feedback
      .map(f => f.parameters[param])
      .filter((v): v is number => typeof v === 'number');
    
    if (values.length === 0) return 0.5;
    return values.reduce((a, b) => a + b, 0) / values.length;
  }

  exportLearningData(): string {
    return JSON.stringify({
      feedbackHistory: this.feedbackHistory,
      learningModel: {
        tagPreferences: Array.from(this.learningModel.tagPreferences.entries()),
        parameterPreferences: Array.from(this.learningModel.parameterPreferences.entries()),
        styleVector: this.learningModel.styleVector,
      },
    });
  }

  importLearningData(data: string): void {
    try {
      const parsed = JSON.parse(data);
      
      this.feedbackHistory = parsed.feedbackHistory || [];
      
      this.learningModel = {
        tagPreferences: new Map(parsed.learningModel.tagPreferences || []),
        parameterPreferences: new Map(parsed.learningModel.parameterPreferences || []),
        styleVector: parsed.learningModel.styleVector || new Array(12).fill(0.5),
      };
    } catch (error) {
      console.error('Failed to import learning data:', error);
    }
  }
}
