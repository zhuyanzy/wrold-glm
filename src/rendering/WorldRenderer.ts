import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GeneratedEnvironment, TerrainFeature, ObjectPlacement } from '../generation/ProceduralGenerator';

export class WorldRenderer {
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private renderer: THREE.WebGLRenderer;
  private controls: OrbitControls;
  private terrain: THREE.Mesh | null = null;
  private features: THREE.Group | null = null;
  private objects: THREE.Group | null = null;
  private animationId: number | null = null;

  constructor(canvas: HTMLCanvasElement) {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x1a1a2e);
    
    const width = canvas.clientWidth || window.innerWidth - 350;
    const height = canvas.clientHeight || window.innerHeight;
    
    this.camera = new THREE.PerspectiveCamera(
      75,
      width / height,
      0.1,
      1000
    );
    this.camera.position.set(0, 30, 50);

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true,
    });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(window.devicePixelRatio);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.05;
    this.controls.maxPolarAngle = Math.PI / 2.1;
    this.controls.minDistance = 10;
    this.controls.maxDistance = 100;

    this.setupLighting();
    this.setupResizeHandler(canvas);
    
    console.log('渲染器初始化完成，尺寸:', width, 'x', height);
  }

  private setupLighting(): void {
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.4);
    this.scene.add(ambientLight);

    const directionalLight = new THREE.DirectionalLight(0xffffff, 0.8);
    directionalLight.position.set(50, 50, 50);
    directionalLight.castShadow = true;
    directionalLight.shadow.mapSize.width = 2048;
    directionalLight.shadow.mapSize.height = 2048;
    directionalLight.shadow.camera.near = 0.5;
    directionalLight.shadow.camera.far = 500;
    directionalLight.shadow.camera.left = -100;
    directionalLight.shadow.camera.right = 100;
    directionalLight.shadow.camera.top = 100;
    directionalLight.shadow.camera.bottom = -100;
    this.scene.add(directionalLight);

    const hemisphereLight = new THREE.HemisphereLight(0x87CEEB, 0x8B4513, 0.3);
    this.scene.add(hemisphereLight);
  }

  private setupResizeHandler(canvas: HTMLCanvasElement): void {
    const resizeObserver = new ResizeObserver(() => {
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      
      this.camera.aspect = width / height;
      this.camera.updateProjectionMatrix();
      
      this.renderer.setSize(width, height);
    });
    
    resizeObserver.observe(canvas.parentElement!);
  }

  renderEnvironment(environment: GeneratedEnvironment): void {
    console.log('开始渲染环境');
    this.clearScene();
    
    this.createTerrain(environment);
    this.createFeatures(environment.terrain.features);
    this.createObjects(environment.objects);
    this.setupAtmosphere(environment.atmosphere);
    this.updateLighting(environment.lighting);
    console.log('环境渲染完成');
  }

  private clearScene(): void {
    if (this.terrain) {
      this.scene.remove(this.terrain);
      this.terrain.geometry.dispose();
      if (Array.isArray(this.terrain.material)) {
        this.terrain.material.forEach(m => m.dispose());
      } else {
        this.terrain.material.dispose();
      }
      this.terrain = null;
    }

    if (this.features) {
      this.scene.remove(this.features);
      this.features.traverse((child) => {
        if (child instanceof THREE.Mesh) {
          child.geometry.dispose();
          if (Array.isArray(child.material)) {
            child.material.forEach(m => m.dispose());
          } else {
            child.material.dispose();
          }
        }
      });
      this.features = null;
    }

    if (this.objects) {
      this.scene.remove(this.objects);
      this.objects.traverse((child) => {
        if (child instanceof THREE.Mesh) {
          child.geometry.dispose();
          if (Array.isArray(child.material)) {
            child.material.forEach(m => m.dispose());
          } else {
            child.material.dispose();
          }
        }
      });
      this.objects = null;
    }
  }

  private createTerrain(environment: GeneratedEnvironment): void {
    const { heightMap, colorMap } = environment.terrain;
    const size = heightMap.length;
    const segments = size - 1;

    console.log('创建地形，大小:', size, '段数:', segments);

    const geometry = new THREE.PlaneGeometry(100, 100, segments, segments);
    geometry.rotateX(-Math.PI / 2);

    const positions = geometry.attributes.position.array as Float32Array;
    const colors = new Float32Array(positions.length);

    for (let i = 0; i < positions.length / 3; i++) {
      const x = Math.floor(i % size);
      const z = Math.floor(i / size);
      
      if (x < size && z < size && heightMap[x] && heightMap[x][z] !== undefined) {
        const height = heightMap[x][z];
        positions[i * 3 + 1] = height * 10;

        if (colorMap[x] && colorMap[x][z]) {
          const color = new THREE.Color(colorMap[x][z]);
          colors[i * 3] = color.r;
          colors[i * 3 + 1] = color.g;
          colors[i * 3 + 2] = color.b;
        }
      }
    }

    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geometry.computeVertexNormals();

    const material = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.8,
      metalness: 0.1,
      flatShading: false,
    });

    this.terrain = new THREE.Mesh(geometry, material);
    this.terrain.receiveShadow = true;
    this.scene.add(this.terrain);
    console.log('地形网格已添加到场景');
  }

  private createFeatures(features: TerrainFeature[]): void {
    this.features = new THREE.Group();

    features.forEach(feature => {
      const mesh = this.createFeatureMesh(feature);
      if (mesh) {
        this.features!.add(mesh);
      }
    });

    this.scene.add(this.features);
    console.log('特征物体已添加，数量:', features.length);
  }

  private createFeatureMesh(feature: TerrainFeature): THREE.Mesh | null {
    let geometry: THREE.BufferGeometry;
    let material: THREE.Material;

    switch (feature.type) {
      case 'tree':
        geometry = this.createTreeGeometry();
        material = new THREE.MeshStandardMaterial({
          color: feature.color,
          roughness: 0.8,
        });
        break;
      
      case 'rock':
        geometry = new THREE.DodecahedronGeometry(feature.scale * 0.5, 0);
        material = new THREE.MeshStandardMaterial({
          color: '#808080',
          roughness: 0.9,
        });
        break;
      
      case 'crystal':
        geometry = new THREE.OctahedronGeometry(feature.scale * 0.5, 0);
        material = new THREE.MeshStandardMaterial({
          color: feature.color,
          roughness: 0.2,
          metalness: 0.8,
          emissive: feature.color,
          emissiveIntensity: 0.3,
        });
        break;
      
      default:
        return null;
    }

    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(...feature.position);
    mesh.rotation.y = feature.rotation;
    mesh.castShadow = true;
    mesh.receiveShadow = true;

    return mesh;
  }

  private createTreeGeometry(): THREE.BufferGeometry {
    const trunkGeometry = new THREE.CylinderGeometry(0.2, 0.3, 2, 8);
    trunkGeometry.translate(0, 1, 0);

    const foliageGeometry = new THREE.ConeGeometry(1.5, 3, 8);
    foliageGeometry.translate(0, 3.5, 0);

    const mergedGeometry = new THREE.BufferGeometry();
    
    const trunkPositions = trunkGeometry.attributes.position.array;
    const foliagePositions = foliageGeometry.attributes.position.array;
    
    const positions = new Float32Array(
      trunkPositions.length + foliagePositions.length
    );
    positions.set(trunkPositions, 0);
    positions.set(foliagePositions, trunkPositions.length);

    mergedGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    mergedGeometry.computeVertexNormals();

    return mergedGeometry;
  }

  private createObjects(objects: ObjectPlacement[]): void {
    this.objects = new THREE.Group();

    objects.forEach(obj => {
      const mesh = this.createObjectMesh(obj);
      if (mesh) {
        this.objects!.add(mesh);
      }
    });

    this.scene.add(this.objects);
    console.log('装饰物体已添加，数量:', objects.length);
  }

  private createObjectMesh(obj: ObjectPlacement): THREE.Mesh | null {
    let geometry: THREE.BufferGeometry;

    switch (obj.type) {
      case 'crystal':
        geometry = new THREE.OctahedronGeometry(1, 0);
        break;
      
      case 'pillar':
        geometry = new THREE.CylinderGeometry(0.5, 0.5, 4, 8);
        break;
      
      case 'arch':
        geometry = new THREE.TorusGeometry(2, 0.3, 8, 16, Math.PI);
        break;
      
      case 'platform':
        geometry = new THREE.BoxGeometry(3, 0.5, 3);
        break;
      
      case 'monolith':
        geometry = new THREE.BoxGeometry(1, 5, 1);
        break;
      
      default:
        geometry = new THREE.BoxGeometry(1, 1, 1);
    }

    const material = new THREE.MeshStandardMaterial({
      color: obj.color,
      roughness: 0.5,
      metalness: 0.3,
      emissive: obj.metadata.glow > 0 ? obj.color : undefined,
      emissiveIntensity: obj.metadata.glow || 0,
    });

    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(...obj.position);
    mesh.rotation.set(...obj.rotation);
    mesh.scale.set(...obj.scale);
    mesh.castShadow = true;
    mesh.receiveShadow = true;

    return mesh;
  }

  private setupAtmosphere(atmosphere: GeneratedEnvironment['atmosphere']): void {
    this.scene.fog = new THREE.FogExp2(
      atmosphere.fogColor,
      atmosphere.fogDensity
    );

    this.scene.background = new THREE.Color(atmosphere.skyColor);
  }

  private updateLighting(lighting: GeneratedEnvironment['lighting']): void {
    const lights = this.scene.children.filter(
      child => child instanceof THREE.DirectionalLight
    ) as THREE.DirectionalLight[];

    if (lights.length > 0) {
      const sunLight = lights[0];
      sunLight.position.set(...lighting.sunPosition);
      sunLight.color.set(lighting.sunColor);
      sunLight.intensity = lighting.sunIntensity;
    }
  }

  startAnimation(): void {
    const animate = () => {
      this.animationId = requestAnimationFrame(animate);
      
      this.controls.update();
      
      if (this.objects) {
        this.objects.children.forEach((child, index) => {
          if (child instanceof THREE.Mesh) {
            const metadata = child.userData as any;
            if (metadata?.animated) {
              child.rotation.y += 0.01;
              child.position.y += Math.sin(Date.now() * 0.001 + index) * 0.01;
            }
          }
        });
      }
      
      this.renderer.render(this.scene, this.camera);
    };

    animate();
  }

  stopAnimation(): void {
    if (this.animationId !== null) {
      cancelAnimationFrame(this.animationId);
      this.animationId = null;
    }
  }

  dispose(): void {
    this.stopAnimation();
    this.clearScene();
    this.renderer.dispose();
    this.controls.dispose();
  }
}
