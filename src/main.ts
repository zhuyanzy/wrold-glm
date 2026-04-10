import { MemoryTagSystem, TagCategory } from './core/MemoryTagSystem';
import { WorldSeedEngine, WorldSeed } from './core/WorldSeedEngine';
import { ProceduralGenerator } from './generation/ProceduralGenerator';
import { WorldRenderer } from './rendering/WorldRenderer';
import { FeedbackLoop } from './feedback/FeedbackLoop';

class ReverieWorldGenerator {
  private memorySystem: MemoryTagSystem;
  private seedEngine: WorldSeedEngine;
  private generator: ProceduralGenerator;
  private renderer!: WorldRenderer;
  private feedbackLoop!: FeedbackLoop;

  constructor() {
    console.log('初始化世界生成器...');
    this.updateStatus('初始化中...');
    
    this.memorySystem = new MemoryTagSystem();
    this.seedEngine = new WorldSeedEngine();
    this.generator = new ProceduralGenerator();
    
    const canvas = document.getElementById('world-canvas') as HTMLCanvasElement;
    if (!canvas) {
      console.error('找不到canvas元素');
      this.updateStatus('错误: 找不到canvas');
      return;
    }
    
    console.log('Canvas元素找到:', canvas);
    this.updateStatus('初始化渲染器...');
    this.renderer = new WorldRenderer(canvas);
    
    this.feedbackLoop = new FeedbackLoop(
      this.memorySystem,
      this.seedEngine,
      this.generator
    );

    this.initializeUI();
    this.setupEventListeners();
    this.renderer.startAnimation();
    
    this.hideLoading();
    console.log('世界生成器初始化完成');
    this.updateStatus('准备就绪');
    
    setTimeout(() => {
      console.log('自动生成默认世界...');
      this.updateStatus('生成默认世界...');
      this.generateNewWorld();
    }, 500);
  }
  
  private updateStatus(message: string): void {
    const statusElement = document.getElementById('status');
    if (statusElement) {
      statusElement.textContent = `状态: ${message}`;
    }
  }

  private initializeUI(): void {
    this.renderTags();
    this.updateHistoryList();
  }

  private renderTags(): void {
    const container = document.getElementById('memory-tags');
    if (!container) return;

    const tags = this.memorySystem.getAllTags();
    const categories = Object.values(TagCategory);

    container.innerHTML = '';

    categories.forEach(category => {
      const categoryTags = tags.filter(t => t.category === category);
      
      if (categoryTags.length > 0) {
        const categoryLabel = document.createElement('div');
        categoryLabel.style.cssText = 'width: 100%; font-size: 11px; color: #888; margin-top: 10px; text-transform: uppercase;';
        categoryLabel.textContent = this.getCategoryLabel(category);
        container.appendChild(categoryLabel);
      }

      categoryTags.forEach(tag => {
        const tagElement = document.createElement('div');
        tagElement.className = 'tag';
        tagElement.textContent = tag.name;
        tagElement.dataset.tagId = tag.id;
        
        tagElement.addEventListener('click', () => {
          this.toggleTag(tag.id, tagElement);
        });

        container.appendChild(tagElement);
      });
    });
  }

  private getCategoryLabel(category: TagCategory): string {
    const labels: Record<TagCategory, string> = {
      [TagCategory.ENVIRONMENT]: '环境',
      [TagCategory.EMOTION]: '情感',
      [TagCategory.OBJECT]: '物体',
      [TagCategory.ATMOSPHERE]: '氛围',
      [TagCategory.STYLE]: '风格',
    };
    return labels[category] || category;
  }

  private toggleTag(tagId: string, element: HTMLElement): void {
    this.memorySystem.toggleTag(tagId);
    element.classList.toggle('active');

    this.feedbackLoop.recordAction({
      type: 'tag_toggle',
      data: { tagId },
      timestamp: Date.now(),
    });
  }

  private setupEventListeners(): void {
    const generateBtn = document.getElementById('generate-seed');
    const evolveBtn = document.getElementById('evolve-seed');
    const likeBtn = document.getElementById('like-world');
    const dislikeBtn = document.getElementById('dislike-world');
    const saveBtn = document.getElementById('save-world');

    generateBtn?.addEventListener('click', () => this.generateNewWorld());
    evolveBtn?.addEventListener('click', () => this.evolveCurrentWorld());
    likeBtn?.addEventListener('click', () => this.submitFeedback('like'));
    dislikeBtn?.addEventListener('click', () => this.submitFeedback('dislike'));
    saveBtn?.addEventListener('click', () => this.saveCurrentWorld());

    this.setupParameterSliders();
  }

  private setupParameterSliders(): void {
    const sliders = ['complexity', 'density', 'colorfulness'];
    
    sliders.forEach(param => {
      const slider = document.getElementById(param) as HTMLInputElement;
      const valueDisplay = document.getElementById(`${param}-value`);
      
      slider?.addEventListener('input', (e) => {
        const value = parseFloat((e.target as HTMLInputElement).value);
        if (valueDisplay) {
          valueDisplay.textContent = value.toFixed(1);
        }

        this.feedbackLoop.recordAction({
          type: 'parameter_change',
          data: { parameter: param, value },
          timestamp: Date.now(),
        });
      });
    });
  }

  private generateNewWorld(): void {
    this.updateStatus('生成种子...');
    const activeTags = this.memorySystem.getActiveTags();
    const customParams = this.getCustomParameters();
    
    const seed = this.seedEngine.generateSeedFromTags(activeTags, customParams);
    
    this.feedbackLoop.recordAction({
      type: 'seed_generate',
      data: { seedId: seed.id },
      timestamp: Date.now(),
    });

    this.updateStatus('渲染世界...');
    this.renderWorld(seed);
    this.updateSeedDisplay(seed);
    this.updateHistoryList();
    this.updateStatus('完成');
  }

  private evolveCurrentWorld(): void {
    const currentSeed = this.seedEngine.getCurrentSeed();
    if (!currentSeed) {
      alert('请先生成一个世界');
      return;
    }

    const evolvedSeed = this.seedEngine.evolveSeed(currentSeed, 0.2);
    
    this.feedbackLoop.recordAction({
      type: 'seed_evolve',
      data: { seedId: evolvedSeed.id, parentSeedId: currentSeed.id },
      timestamp: Date.now(),
    });

    this.renderWorld(evolvedSeed);
    this.updateSeedDisplay(evolvedSeed);
    this.updateHistoryList();
  }

  private getCustomParameters() {
    return {
      complexity: parseFloat((document.getElementById('complexity') as HTMLInputElement)?.value || '0.5'),
      density: parseFloat((document.getElementById('density') as HTMLInputElement)?.value || '0.5'),
      colorfulness: parseFloat((document.getElementById('colorfulness') as HTMLInputElement)?.value || '0.5'),
    };
  }

  private renderWorld(seed: WorldSeed): void {
    try {
      console.log('开始生成世界，种子参数:', seed.parameters);
      
      const environment = this.generator.generateEnvironment(seed.parameters);
      console.log('环境生成完成:', environment);
      
      const diffusionSteps = 3;
      let processedEnvironment = environment;
      for (let i = 0; i < diffusionSteps; i++) {
        processedEnvironment = this.generator.applyDiffusionStep(processedEnvironment, i);
      }

      this.renderer.renderEnvironment(processedEnvironment);
      console.log('渲染完成');
    } catch (error) {
      console.error('渲染世界失败:', error);
    }
  }

  private updateSeedDisplay(seed: WorldSeed): void {
    const seedDisplay = document.getElementById('current-seed');
    if (seedDisplay) {
      seedDisplay.textContent = `${seed.hash} (Gen ${seed.generation})`;
    }
  }

  private updateHistoryList(): void {
    const historyList = document.getElementById('history-list');
    if (!historyList) return;

    const history = this.seedEngine.getSeedHistory();
    
    historyList.innerHTML = '';
    
    history.slice(0, 5).forEach(seed => {
      const item = document.createElement('div');
      item.className = 'info-box';
      item.style.cssText = 'margin: 5px 0; cursor: pointer; padding: 8px;';
      item.innerHTML = `
        <div style="font-size: 12px; font-family: monospace;">${seed.hash}</div>
        <div style="font-size: 11px; color: #888;">Gen ${seed.generation} | Feedback: ${seed.feedback}</div>
      `;
      
      item.addEventListener('click', () => {
        this.renderWorld(seed);
        this.updateSeedDisplay(seed);
      });
      
      historyList.appendChild(item);
    });
  }

  private submitFeedback(type: 'like' | 'dislike'): void {
    try {
      this.feedbackLoop.submitFeedback(type);
      
      const notification = document.createElement('div');
      notification.style.cssText = `
        position: fixed;
        top: 20px;
        right: 20px;
        background: ${type === 'like' ? '#4CAF50' : '#f44336'};
        color: white;
        padding: 12px 24px;
        border-radius: 8px;
        z-index: 1000;
        animation: fadeIn 0.3s;
      `;
      notification.textContent = type === 'like' ? '👍 已记录喜欢' : '👎 已记录不喜欢';
      document.body.appendChild(notification);
      
      setTimeout(() => notification.remove(), 2000);

      const suggestion = this.feedbackLoop.suggestNextAction();
      if (suggestion) {
        console.log('建议:', suggestion);
      }

      this.updateHistoryList();
    } catch (error) {
      console.error('反馈提交失败:', error);
    }
  }

  private saveCurrentWorld(): void {
    const currentSeed = this.seedEngine.getCurrentSeed();
    if (!currentSeed) {
      alert('没有可保存的世界');
      return;
    }

    const saveData = {
      seed: currentSeed,
      learningData: this.feedbackLoop.exportLearningData(),
      savedAt: Date.now(),
    };

    const blob = new Blob([JSON.stringify(saveData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    
    const a = document.createElement('a');
    a.href = url;
    a.download = `reverie-world-${currentSeed.hash}.json`;
    a.click();
    
    URL.revokeObjectURL(url);
  }

  private hideLoading(): void {
    const loading = document.getElementById('loading');
    const app = document.getElementById('app');
    
    if (loading) loading.classList.add('hidden');
    if (app) app.classList.remove('hidden');
  }
}

window.addEventListener('DOMContentLoaded', () => {
  new ReverieWorldGenerator();
});
