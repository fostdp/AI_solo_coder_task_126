document.addEventListener('DOMContentLoaded', () => {
  
  const RoadPresets = {
    basic: {
      name: '基础网格',
      description: '2条横向主干道 + 3条纵向主干道，共6个十字路口',
      roads: {
        horizontal: [
          { y: 200, startX: 0, endX: 800 },
          { y: 400, startX: 0, endX: 800 }
        ],
        vertical: [
          { x: 200, startY: 0, endY: 600 },
          { x: 400, startY: 0, endY: 600 },
          { x: 600, startY: 0, endY: 600 }
        ]
      },
      scale: 1
    },
    
    grid: {
      name: '棋盘式网格',
      description: '4x4棋盘式路网，共16个十字路口，适合高密度交通测试',
      roads: (() => {
        const horizontal = [];
        const vertical = [];
        const startOffset = 100;
        const spacing = 150;
        
        for (let i = 0; i < 4; i++) {
          horizontal.push({ y: startOffset + i * spacing, startX: 0, endX: 800 });
          vertical.push({ x: startOffset + i * spacing + 50, startY: 0, endY: 600 });
        }
        
        return { horizontal, vertical };
      })(),
      scale: 0.8
    },
    
    ring: {
      name: '环形放射路',
      description: '3条环形路 + 8条放射路，模拟城市中心环形交通',
      roads: (() => {
        const horizontal = [];
        const vertical = [];
        const centerX = 400;
        const centerY = 300;
        
        horizontal.push({ y: 150, startX: 200, endX: 600 });
        horizontal.push({ y: 300, startX: 50, endX: 750 });
        horizontal.push({ y: 450, startX: 200, endX: 600 });
        
        vertical.push({ x: 250, startY: 150, endY: 450 });
        vertical.push({ x: 400, startY: 50, endY: 550 });
        vertical.push({ x: 550, startY: 150, endY: 450 });
        
        return { horizontal, vertical };
      })(),
      scale: 1
    },
    
    realmap: {
      name: '简化真实地图',
      description: '模拟城市中心商务区路网，包含主干道和支路',
      roads: (() => {
        const horizontal = [];
        const vertical = [];
        
        horizontal.push({ y: 120, startX: 50, endX: 750 });
        horizontal.push({ y: 240, startX: 100, endX: 700 });
        horizontal.push({ y: 360, startX: 0, endX: 800 });
        horizontal.push({ y: 480, startX: 150, endX: 650 });
        
        vertical.push({ x: 160, startY: 50, endY: 550 });
        vertical.push({ x: 320, startY: 100, endY: 500 });
        vertical.push({ x: 480, startY: 50, endY: 550 });
        vertical.push({ x: 640, startY: 100, endY: 500 });
        
        return { horizontal, vertical };
      })(),
      scale: 0.9
    }
  };
  
  class Car {
    constructor(id, startRoad, direction, color, simulation) {
      this.id = id;
      this.color = color || this.getRandomColor();
      this.speed = simulation.config.carSpeed + Math.random() * 1 - 0.5;
      this.maxSpeed = this.speed;
      this.width = simulation.config.carWidth;
      this.height = simulation.config.carHeight;
      this.direction = direction;
      this.currentRoad = startRoad;
      this.simulation = simulation;
      
      this.isTurning = false;
      this.turnProgress = 0;
      this.turnDirection = null;
      this.turnCenter = null;
      this.turnAngle = 0;
      this.stopped = false;
      this.stopTime = 0;
      this.totalDistance = 0;
      this.startTime = simulation.simulationTime;
      
      this.diverted = false;
      this.diversionPath = null;
      
      const config = simulation.config;
      if (this.direction === 'right' || this.direction === 'left') {
        this.y = startRoad.y + (Math.random() > 0.5 ? config.laneWidth / 4 : -config.laneWidth / 4);
        if (this.direction === 'right') {
          this.x = -this.width;
        } else {
          this.x = 800;
        }
      } else {
        this.x = startRoad.x + (Math.random() > 0.5 ? config.laneWidth / 4 : -config.laneWidth / 4);
        if (this.direction === 'down') {
          this.y = -this.height;
        } else {
          this.y = 600;
        }
      }
    }
    
    getRandomColor() {
      const colors = [
        '#e74c3c', '#3498db', '#2ecc71', '#f39c12', '#9b59b6',
        '#1abc9c', '#e67e22', '#34495e', '#95a5a6', '#d35400'
      ];
      return colors[Math.floor(Math.random() * colors.length)];
    }
    
    update(dt) {
      if (this.isTurning) {
        this.turnProgress += dt * this.speed * 0.5;
        if (this.turnProgress >= 1) {
          this.isTurning = false;
          this.turnProgress = 0;
          this.completeTurn();
        } else {
          this.updateTurningPosition();
        }
        return;
      }
      
      if (this.stopped) {
        this.stopTime += dt;
        if (this.stopTime > this.simulation.config.maxStopTime) {
          this.stopped = false;
          this.stopTime = 0;
        } else {
          return;
        }
      }
      
      this.speed = this.maxSpeed;
      this.checkAccidentDiversion();
      this.checkCollisions();
      this.checkTrafficLights();
      
      if (!this.stopped) {
        const distance = this.speed * dt * 60;
        this.totalDistance += distance;
        
        switch (this.direction) {
          case 'right':
            this.x += distance;
            break;
          case 'left':
            this.x -= distance;
            break;
          case 'down':
            this.y += distance;
            break;
          case 'up':
            this.y -= distance;
            break;
        }
        
        this.checkIntersections();
      }
    }
    
    checkAccidentDiversion() {
      const accidents = this.simulation.accidents;
      for (const accident of accidents) {
        if (this.isApproachingAccident(accident)) {
          if (!this.diverted) {
            this.attemptDiversion(accident);
          }
        }
      }
    }
    
    isApproachingAccident(accident) {
      const detectionDistance = 80;
      
      if (this.direction === 'right' || this.direction === 'left') {
        if (accident.roadType !== 'horizontal') return false;
        if (Math.abs(this.y - accident.y) > this.simulation.config.roadWidth / 2) return false;
        
        if (this.direction === 'right') {
          return this.x < accident.x && this.x + this.width > accident.x - detectionDistance;
        } else {
          return this.x > accident.x && this.x < accident.x + detectionDistance;
        }
      } else {
        if (accident.roadType !== 'vertical') return false;
        if (Math.abs(this.x - accident.x) > this.simulation.config.roadWidth / 2) return false;
        
        if (this.direction === 'down') {
          return this.y < accident.y && this.y + this.height > accident.y - detectionDistance;
        } else {
          return this.y > accident.y && this.y < accident.y + detectionDistance;
        }
      }
    }
    
    attemptDiversion(accident) {
      const nearIntersection = this.findNearestIntersectionBeforeAccident(accident);
      if (nearIntersection) {
        this.stopped = true;
        if (Math.random() < 0.05) {
          this.startDiversionTurn(nearIntersection);
        }
      }
    }
    
    findNearestIntersectionBeforeAccident(accident) {
      let nearest = null;
      let minDist = Infinity;
      
      for (const intersection of this.simulation.intersections) {
        let dist = Infinity;
        
        if (this.direction === 'right' || this.direction === 'left') {
          if (Math.abs(this.y - intersection.y) < this.simulation.config.roadWidth / 2) {
            if (this.direction === 'right' && intersection.x < accident.x) {
              dist = accident.x - intersection.x;
            } else if (this.direction === 'left' && intersection.x > accident.x) {
              dist = intersection.x - accident.x;
            }
          }
        } else {
          if (Math.abs(this.x - intersection.x) < this.simulation.config.roadWidth / 2) {
            if (this.direction === 'down' && intersection.y < accident.y) {
              dist = accident.y - intersection.y;
            } else if (this.direction === 'up' && intersection.y > accident.y) {
              dist = intersection.y - accident.y;
            }
          }
        }
        
        if (dist < minDist && dist < 150) {
          minDist = dist;
          nearest = intersection;
        }
      }
      
      return nearest;
    }
    
    startDiversionTurn(intersection) {
      if (this.direction === 'right') {
        this.direction = 'right';
        this.turnDirection = 'left';
      } else if (this.direction === 'left') {
        this.direction = 'left';
        this.turnDirection = 'right';
      } else if (this.direction === 'down') {
        this.direction = 'down';
        this.turnDirection = 'right';
      } else if (this.direction === 'up') {
        this.direction = 'up';
        this.turnDirection = 'left';
      }
      
      this.isTurning = true;
      this.turnProgress = 0;
      this.turnCenter = { x: intersection.x, y: intersection.y };
      this.diverted = true;
      
      if (this.direction === 'right' && this.turnDirection === 'left') {
        this.turnAngle = -Math.PI / 2;
      } else if (this.direction === 'left' && this.turnDirection === 'right') {
        this.turnAngle = -Math.PI / 2;
      } else if (this.direction === 'down' && this.turnDirection === 'right') {
        this.turnAngle = Math.PI / 2;
      } else if (this.direction === 'up' && this.turnDirection === 'left') {
        this.turnAngle = Math.PI / 2;
      }
      
      this.stopped = false;
    }
    
    checkCollisions() {
      const stopDistance = 30;
      const cars = this.simulation.cars;
      
      for (const otherCar of cars) {
        if (otherCar.id === this.id) continue;
        
        let shouldStop = false;
        let distance = 0;
        
        if (this.direction === 'right' && otherCar.direction === 'right') {
          if (Math.abs(this.y - otherCar.y) < 10 && otherCar.x > this.x) {
            distance = otherCar.x - this.x - this.width;
            shouldStop = distance < stopDistance;
          }
        } else if (this.direction === 'left' && otherCar.direction === 'left') {
          if (Math.abs(this.y - otherCar.y) < 10 && otherCar.x < this.x) {
            distance = this.x - otherCar.x - otherCar.width;
            shouldStop = distance < stopDistance;
          }
        } else if (this.direction === 'down' && otherCar.direction === 'down') {
          if (Math.abs(this.x - otherCar.x) < 10 && otherCar.y > this.y) {
            distance = otherCar.y - this.y - this.height;
            shouldStop = distance < stopDistance;
          }
        } else if (this.direction === 'up' && otherCar.direction === 'up') {
          if (Math.abs(this.x - otherCar.x) < 10 && otherCar.y < this.y) {
            distance = this.y - otherCar.y - otherCar.height;
            shouldStop = distance < stopDistance;
          }
        }
        
        if (shouldStop) {
          this.stopped = true;
          this.speed = 0;
          return;
        }
      }
      
      this.stopped = false;
    }
    
    isInIntersection(intersection) {
      const halfRoadWidth = this.simulation.config.roadWidth / 2;
      const carCenterX = this.x + this.width / 2;
      const carCenterY = this.y + this.height / 2;
      
      return Math.abs(carCenterX - intersection.x) < halfRoadWidth &&
             Math.abs(carCenterY - intersection.y) < halfRoadWidth;
    }
    
    checkTrafficLights() {
      const stopDistance = 50;
      
      for (const intersection of this.simulation.intersections) {
        if (this.isInIntersection(intersection)) {
          this.stopped = false;
          continue;
        }
        
        let isApproaching = false;
        let lightColor = null;
        let distance = 0;
        
        if (this.direction === 'right' || this.direction === 'left') {
          if (Math.abs(this.y - intersection.y) < this.simulation.config.roadWidth / 2) {
            if (this.direction === 'right' && this.x < intersection.x && this.x + this.width > intersection.x - stopDistance) {
              isApproaching = true;
              lightColor = intersection.horizontalLight;
              distance = intersection.x - this.x - this.width;
            } else if (this.direction === 'left' && this.x > intersection.x && this.x < intersection.x + stopDistance) {
              isApproaching = true;
              lightColor = intersection.horizontalLight;
              distance = this.x - intersection.x;
            }
          }
        } else {
          if (Math.abs(this.x - intersection.x) < this.simulation.config.roadWidth / 2) {
            if (this.direction === 'down' && this.y < intersection.y && this.y + this.height > intersection.y - stopDistance) {
              isApproaching = true;
              lightColor = intersection.verticalLight;
              distance = intersection.y - this.y - this.height;
            } else if (this.direction === 'up' && this.y > intersection.y && this.y < intersection.y + stopDistance) {
              isApproaching = true;
              lightColor = intersection.verticalLight;
              distance = this.y - intersection.y;
            }
          }
        }
        
        if (isApproaching && lightColor === 'red' && distance > 0 && distance < stopDistance) {
          this.stopped = true;
          this.speed = 0;
          return;
        } else if (isApproaching && lightColor === 'green') {
          this.stopped = false;
        }
      }
    }
    
    checkIntersections() {
      const turnChance = 0.3;
      
      for (const intersection of this.simulation.intersections) {
        if (this.isNearIntersection(intersection) && Math.random() < turnChance * 0.01) {
          this.startTurn(intersection);
          break;
        }
      }
    }
    
    isNearIntersection(intersection) {
      const threshold = 10;
      
      if (this.direction === 'right' || this.direction === 'left') {
        return Math.abs(this.y - intersection.y) < this.simulation.config.roadWidth / 2 &&
               Math.abs(this.x + this.width / 2 - intersection.x) < threshold;
      } else {
        return Math.abs(this.x - intersection.x) < this.simulation.config.roadWidth / 2 &&
               Math.abs(this.y + this.height / 2 - intersection.y) < threshold;
      }
    }
    
    startTurn(intersection) {
      const possibleTurns = [];
      
      if (this.direction === 'right') {
        possibleTurns.push('left', 'straight');
      } else if (this.direction === 'left') {
        possibleTurns.push('right', 'straight');
      } else if (this.direction === 'down') {
        possibleTurns.push('right', 'straight');
      } else if (this.direction === 'up') {
        possibleTurns.push('left', 'straight');
      }
      
      if (possibleTurns.length === 0) return;
      
      const turnChoice = possibleTurns[Math.floor(Math.random() * possibleTurns.length)];
      
      if (turnChoice === 'straight') return;
      
      this.isTurning = true;
      this.turnDirection = turnChoice;
      this.turnProgress = 0;
      this.turnCenter = { x: intersection.x, y: intersection.y };
      
      if (this.direction === 'right' && turnChoice === 'left') {
        this.turnAngle = -Math.PI / 2;
      } else if (this.direction === 'left' && turnChoice === 'right') {
        this.turnAngle = -Math.PI / 2;
      } else if (this.direction === 'down' && turnChoice === 'right') {
        this.turnAngle = Math.PI / 2;
      } else if (this.direction === 'up' && turnChoice === 'left') {
        this.turnAngle = Math.PI / 2;
      }
    }
    
    updateTurningPosition() {
      const radius = this.simulation.config.roadWidth / 2;
      const progress = this.turnProgress;
      let startAngle = 0;
      
      if (this.direction === 'right' && this.turnDirection === 'left') {
        startAngle = 0;
      } else if (this.direction === 'left' && this.turnDirection === 'right') {
        startAngle = Math.PI;
      } else if (this.direction === 'down' && this.turnDirection === 'right') {
        startAngle = Math.PI / 2;
      } else if (this.direction === 'up' && this.turnDirection === 'left') {
        startAngle = -Math.PI / 2;
      }
      
      const currentAngle = startAngle + this.turnAngle * progress;
      this.x = this.turnCenter.x + Math.cos(currentAngle) * radius;
      this.y = this.turnCenter.y + Math.sin(currentAngle) * radius;
    }
    
    completeTurn() {
      const roads = this.simulation.roads;
      
      if (this.direction === 'right' && this.turnDirection === 'left') {
        this.direction = 'up';
        this.currentRoad = roads.vertical.find(r => Math.abs(r.x - this.x) < 50);
      } else if (this.direction === 'left' && this.turnDirection === 'right') {
        this.direction = 'down';
        this.currentRoad = roads.vertical.find(r => Math.abs(r.x - this.x) < 50);
      } else if (this.direction === 'down' && this.turnDirection === 'right') {
        this.direction = 'right';
        this.currentRoad = roads.horizontal.find(r => Math.abs(r.y - this.y) < 50);
      } else if (this.direction === 'up' && this.turnDirection === 'left') {
        this.direction = 'left';
        this.currentRoad = roads.horizontal.find(r => Math.abs(r.y - this.y) < 50);
      }
    }
    
    draw(ctx) {
      ctx.save();
      ctx.translate(this.x + this.width / 2, this.y + this.height / 2);
      
      let angle = 0;
      if (this.isTurning) {
        let startAngle = 0;
        if (this.direction === 'right' && this.turnDirection === 'left') {
          startAngle = 0;
        } else if (this.direction === 'left' && this.turnDirection === 'right') {
          startAngle = Math.PI;
        } else if (this.direction === 'down' && this.turnDirection === 'right') {
          startAngle = Math.PI / 2;
        } else if (this.direction === 'up' && this.turnDirection === 'left') {
          startAngle = -Math.PI / 2;
        }
        angle = startAngle + this.turnAngle * this.turnProgress;
      } else {
        if (this.direction === 'right') angle = 0;
        else if (this.direction === 'left') angle = Math.PI;
        else if (this.direction === 'down') angle = Math.PI / 2;
        else if (this.direction === 'up') angle = -Math.PI / 2;
      }
      
      ctx.rotate(angle);
      
      ctx.fillStyle = this.color;
      ctx.fillRect(-this.width / 2, -this.height / 2, this.width, this.height);
      
      ctx.fillStyle = '#333';
      ctx.fillRect(-this.width / 2 + 2, -this.height / 2 + 2, 4, 4);
      ctx.fillRect(-this.width / 2 + 2, this.height / 2 - 6, 4, 4);
      ctx.fillRect(this.width / 2 - 6, -this.height / 2 + 2, 4, 4);
      ctx.fillRect(this.width / 2 - 6, this.height / 2 - 6, 4, 4);
      
      if (this.stopped) {
        ctx.fillStyle = 'red';
        ctx.fillRect(-this.width / 2, -this.height / 2 + 2, 2, 2);
        ctx.fillRect(-this.width / 2, this.height / 2 - 4, 2, 2);
      }
      
      if (this.diverted) {
        ctx.fillStyle = '#f39c12';
        ctx.beginPath();
        ctx.arc(0, -this.height / 2 - 5, 3, 0, Math.PI * 2);
        ctx.fill();
      }
      
      ctx.restore();
    }
    
    isOffScreen() {
      return this.x < -100 || this.x > 900 ||
             this.y < -100 || this.y > 700;
    }
    
    getAverageSpeed() {
      const elapsed = this.simulation.simulationTime - this.startTime;
      if (elapsed <= 0) return 0;
      return this.totalDistance / elapsed;
    }
  }
  
  class TrafficSimulation {
    constructor(canvas, config = {}) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      
      this.config = {
        redLightDuration: config.redLightDuration || 10,
        greenLightDuration: config.greenLightDuration || 10,
        trafficDensity: config.trafficDensity || 30,
        roadWidth: 60,
        laneWidth: 30,
        carSpeed: 2,
        carWidth: 20,
        carHeight: 12,
        gridSize: 200,
        pixelsPerMeter: 10,
        maxStopTime: 30,
        maxCarsPerIntersection: 4,
        accidentChance: config.accidentChance || 0.02,
        ...config
      };
      
      this.isRunning = false;
      this.simulationTime = 0;
      this.lastTime = 0;
      this.cars = [];
      this.carIdCounter = 0;
      this.spawnTimer = 0;
      this.accidentTimer = 0;
      this.accidents = [];
      this.roads = { horizontal: [], vertical: [] };
      this.intersections = [];
      this.statsHistory = {
        timestamps: [],
        avgSpeeds: [],
        queueLengths: []
      };
      
      this.setRoadPreset('basic');
    }
    
    setRoadPreset(presetName) {
      const preset = RoadPresets[presetName] || RoadPresets.basic;
      this.roads = JSON.parse(JSON.stringify(preset.roads));
      this.currentPreset = presetName;
      this.presetScale = preset.scale || 1;
      
      this.intersections = [];
      for (const hRoad of this.roads.horizontal) {
        for (const vRoad of this.roads.vertical) {
          this.intersections.push({
            x: vRoad.x,
            y: hRoad.y,
            horizontalLight: 'green',
            verticalLight: 'red',
            timer: 0,
            horizontalYellow: false,
            verticalYellow: false
          });
        }
      }
      
      this.cars = [];
      this.accidents = [];
    }
    
    spawnCar() {
      const roadTypes = ['horizontal', 'vertical'];
      const roadType = roadTypes[Math.floor(Math.random() * roadTypes.length)];
      
      let road, direction;
      
      if (roadType === 'horizontal' && this.roads.horizontal.length > 0) {
        road = this.roads.horizontal[Math.floor(Math.random() * this.roads.horizontal.length)];
        direction = Math.random() > 0.5 ? 'right' : 'left';
      } else if (this.roads.vertical.length > 0) {
        road = this.roads.vertical[Math.floor(Math.random() * this.roads.vertical.length)];
        direction = Math.random() > 0.5 ? 'down' : 'up';
      } else {
        return;
      }
      
      this.cars.push(new Car(this.carIdCounter++, road, direction, null, this));
    }
    
    triggerAccident() {
      if (this.roads.horizontal.length === 0 && this.roads.vertical.length === 0) return;
      
      const roadTypes = ['horizontal', 'vertical'];
      const roadType = roadTypes[Math.floor(Math.random() * roadTypes.length)];
      
      let road;
      if (roadType === 'horizontal' && this.roads.horizontal.length > 0) {
        road = this.roads.horizontal[Math.floor(Math.random() * this.roads.horizontal.length)];
      } else if (this.roads.vertical.length > 0) {
        road = this.roads.vertical[Math.floor(Math.random() * this.roads.vertical.length)];
      } else {
        return;
      }
      
      const accident = {
        id: Date.now(),
        roadType: roadType,
        x: roadType === 'horizontal' ? 
           Math.random() * 600 + 100 : road.x,
        y: roadType === 'horizontal' ? 
           road.y : Math.random() * 400 + 100,
        duration: 15 + Math.random() * 10,
        startTime: this.simulationTime
      };
      
      this.accidents.push(accident);
      return accident;
    }
    
    clearAccident(accidentId) {
      if (accidentId) {
        this.accidents = this.accidents.filter(a => a.id !== accidentId);
      } else {
        this.accidents = [];
      }
    }
    
    updateTrafficLights(dt) {
      for (const intersection of this.intersections) {
        intersection.timer += dt;
        
        if (intersection.horizontalLight === 'green' && 
            intersection.timer >= this.config.greenLightDuration) {
          intersection.horizontalLight = 'red';
          intersection.verticalLight = 'green';
          intersection.timer = 0;
        } else if (intersection.verticalLight === 'green' && 
                   intersection.timer >= this.config.greenLightDuration) {
          intersection.verticalLight = 'red';
          intersection.horizontalLight = 'green';
          intersection.timer = 0;
        }
      }
    }
    
    updateAccidents(dt) {
      this.accidentTimer += dt;
      
      const accidentChancePerSecond = this.config.accidentChance / 60;
      if (Math.random() < accidentChancePerSecond * dt && this.accidents.length < 3) {
        this.triggerAccident();
      }
      
      this.accidents = this.accidents.filter(accident => {
        return (this.simulationTime - accident.startTime) < accident.duration;
      });
    }
    
    calculateStats() {
      let totalSpeed = 0;
      let stoppedCars = 0;
      let movingCars = 0;
      
      if (this.cars.length === 0) {
        return {
          avgSpeed: 0,
          queueLength: 0,
          carCount: 0
        };
      }
      
      for (const car of this.cars) {
        if (car.stopped) {
          stoppedCars++;
        } else {
          const carSpeed = car.getAverageSpeed();
          if (isFinite(carSpeed) && carSpeed >= 0) {
            totalSpeed += carSpeed;
            movingCars++;
          }
        }
      }
      
      let avgSpeed = 0;
      if (movingCars > 0 && isFinite(totalSpeed) && this.config.pixelsPerMeter > 0) {
        avgSpeed = (totalSpeed / movingCars / this.config.pixelsPerMeter * 3.6);
      }
      
      if (!isFinite(avgSpeed) || avgSpeed < 0) {
        avgSpeed = 0;
      }
      
      const queueLength = stoppedCars;
      
      return {
        avgSpeed: parseFloat(avgSpeed.toFixed(1)),
        queueLength,
        carCount: this.cars.length
      };
    }
    
    drawRoads() {
      const ctx = this.ctx;
      
      ctx.fillStyle = '#7f8c8d';
      for (const road of this.roads.horizontal) {
        ctx.fillRect(road.startX, road.y - this.config.roadWidth / 2, 
                     road.endX - road.startX, this.config.roadWidth);
      }
      for (const road of this.roads.vertical) {
        ctx.fillRect(road.x - this.config.roadWidth / 2, road.startY, 
                     this.config.roadWidth, road.endY - road.startY);
      }
      
      ctx.strokeStyle = '#f1c40f';
      ctx.lineWidth = 2;
      ctx.setLineDash([20, 15]);
      
      for (const road of this.roads.horizontal) {
        ctx.beginPath();
        ctx.moveTo(road.startX, road.y);
        ctx.lineTo(road.endX, road.y);
        ctx.stroke();
      }
      
      for (const road of this.roads.vertical) {
        ctx.beginPath();
        ctx.moveTo(road.x, road.startY);
        ctx.lineTo(road.x, road.endY);
        ctx.stroke();
      }
      
      ctx.setLineDash([]);
    }
    
    drawIntersections() {
      const ctx = this.ctx;
      
      for (const intersection of this.intersections) {
        const x = intersection.x;
        const y = intersection.y;
        const size = this.config.roadWidth / 2;
        
        ctx.fillStyle = '#95a5a6';
        ctx.fillRect(x - size, y - size, size * 2, size * 2);
        
        this.drawTrafficLight(x - size - 20, y - 30, intersection.horizontalLight, 'horizontal');
        this.drawTrafficLight(x + size + 10, y + 10, intersection.horizontalLight, 'horizontal');
        this.drawTrafficLight(x - 30, y - size - 20, intersection.verticalLight, 'vertical');
        this.drawTrafficLight(x + 10, y + size + 10, intersection.verticalLight, 'vertical');
      }
    }
    
    drawTrafficLight(x, y, color, orientation) {
      const ctx = this.ctx;
      const lightSize = 12;
      const spacing = 18;
      
      ctx.fillStyle = '#2c3e50';
      if (orientation === 'horizontal') {
        ctx.fillRect(x - 5, y - 5, spacing * 2 + 10, lightSize + 10);
      } else {
        ctx.fillRect(x - 5, y - 5, lightSize + 10, spacing * 2 + 10);
      }
      
      if (orientation === 'horizontal') {
        ctx.fillStyle = color === 'red' ? '#e74c3c' : '#7f8c8d';
        ctx.beginPath();
        ctx.arc(x, y + lightSize / 2, lightSize / 2, 0, Math.PI * 2);
        ctx.fill();
        
        ctx.fillStyle = color === 'green' ? '#2ecc71' : '#7f8c8d';
        ctx.beginPath();
        ctx.arc(x + spacing, y + lightSize / 2, lightSize / 2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = color === 'red' ? '#e74c3c' : '#7f8c8d';
        ctx.beginPath();
        ctx.arc(x + lightSize / 2, y, lightSize / 2, 0, Math.PI * 2);
        ctx.fill();
        
        ctx.fillStyle = color === 'green' ? '#2ecc71' : '#7f8c8d';
        ctx.beginPath();
        ctx.arc(x + lightSize / 2, y + spacing, lightSize / 2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    
    drawAccidents() {
      const ctx = this.ctx;
      
      for (const accident of this.accidents) {
        ctx.save();
        ctx.translate(accident.x, accident.y);
        
        ctx.fillStyle = 'rgba(231, 76, 60, 0.3)';
        ctx.beginPath();
        ctx.arc(0, 0, 30, 0, Math.PI * 2);
        ctx.fill();
        
        ctx.fillStyle = '#e74c3c';
        ctx.font = 'bold 20px Arial';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('⚠️', 0, 0);
        
        ctx.fillStyle = '#e74c3c';
        ctx.font = '10px Arial';
        const remaining = Math.ceil(accident.duration - (this.simulationTime - accident.startTime));
        ctx.fillText(`${remaining}s`, 0, 25);
        
        ctx.restore();
      }
    }
    
    update(dt) {
      if (!this.isRunning) return;
      
      this.simulationTime += dt;
      
      this.updateTrafficLights(dt);
      this.updateAccidents(dt);
      
      this.spawnTimer += dt;
      const spawnInterval = 60 / this.config.trafficDensity;
      if (spawnTimer >= spawnInterval) {
        this.spawnCar();
        this.spawnTimer = 0;
      }
      
      for (const car of this.cars) {
        car.update(dt);
      }
      
      this.cars = this.cars.filter(car => !car.isOffScreen());
      
      const stats = this.calculateStats();
      if (this.simulationTime > 0 && Math.floor(this.simulationTime) % 2 === 0) {
        this.statsHistory.timestamps.push(Math.floor(this.simulationTime));
        this.statsHistory.avgSpeeds.push(stats.avgSpeed);
        this.statsHistory.queueLengths.push(stats.queueLength);
        
        if (this.statsHistory.timestamps.length > 50) {
          this.statsHistory.timestamps.shift();
          this.statsHistory.avgSpeeds.shift();
          this.statsHistory.queueLengths.shift();
        }
      }
      
      return stats;
    }
    
    render() {
      const ctx = this.ctx;
      
      ctx.fillStyle = '#ecf0f1';
      ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
      
      this.drawRoads();
      this.drawIntersections();
      this.drawAccidents();
      
      for (const car of this.cars) {
        car.draw(ctx);
      }
    }
    
    reset() {
      this.isRunning = false;
      this.simulationTime = 0;
      this.cars = [];
      this.carIdCounter = 0;
      this.spawnTimer = 0;
      this.accidentTimer = 0;
      this.accidents = [];
      this.statsHistory = {
        timestamps: [],
        avgSpeeds: [],
        queueLengths: []
      };
      
      for (const intersection of this.intersections) {
        intersection.horizontalLight = 'green';
        intersection.verticalLight = 'red';
        intersection.timer = 0;
      }
    }
    
    start() {
      this.isRunning = true;
      this.lastTime = performance.now() / 1000;
    }
    
    pause() {
      this.isRunning = false;
    }
  }
  
  class ComparisonManager {
    constructor() {
      this.simulationA = null;
      this.simulationB = null;
      this.isRunning = false;
      this.lastTime = 0;
      this.chart = null;
      this.chartData = {
        labels: [],
        speedA: [],
        speedB: [],
        queueA: [],
        queueB: []
      };
    }
    
    init() {
      const canvasA = document.getElementById('trafficCanvasA');
      const canvasB = document.getElementById('trafficCanvasB');
      
      if (!canvasA || !canvasB) return false;
      
      this.simulationA = new TrafficSimulation(canvasA, {
        redLightDuration: 5,
        greenLightDuration: 5,
        accidentChance: 0
      });
      
      this.simulationB = new TrafficSimulation(canvasB, {
        redLightDuration: 15,
        greenLightDuration: 15,
        accidentChance: 0
      });
      
      this.initChart();
      return true;
    }
    
    initChart() {
      const ctx = document.getElementById('comparisonChart');
      if (!ctx) return;
      
      this.chart = new Chart(ctx, {
        type: 'line',
        data: {
          labels: [],
          datasets: [
            {
              label: '策略A - 平均车速 (km/h)',
              data: [],
              borderColor: '#3498db',
              backgroundColor: 'rgba(52, 152, 219, 0.1)',
              tension: 0.4
            },
            {
              label: '策略B - 平均车速 (km/h)',
              data: [],
              borderColor: '#e74c3c',
              backgroundColor: 'rgba(231, 76, 60, 0.1)',
              tension: 0.4
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          scales: {
            y: {
              beginAtZero: true,
              title: {
                display: true,
                text: '平均车速 (km/h)'
              }
            },
            x: {
              title: {
                display: true,
                text: '时间 (秒)'
              }
            }
          },
          plugins: {
            legend: {
              position: 'top'
            }
          },
          animation: false
        }
      });
    }
    
    setStrategyA(redDuration, greenDuration) {
      if (this.simulationA) {
        this.simulationA.config.redLightDuration = redDuration;
        this.simulationA.config.greenLightDuration = greenDuration;
      }
    }
    
    setStrategyB(redDuration, greenDuration) {
      if (this.simulationB) {
        this.simulationB.config.redLightDuration = redDuration;
        this.simulationB.config.greenLightDuration = greenDuration;
      }
    }
    
    update() {
      if (!this.isRunning || !this.simulationA || !this.simulationB) return null;
      
      const currentTime = performance.now() / 1000;
      const dt = Math.min(currentTime - this.lastTime, 0.1);
      this.lastTime = currentTime;
      
      const statsA = this.simulationA.update(dt);
      const statsB = this.simulationB.update(dt);
      
      this.simulationA.render();
      this.simulationB.render();
      
      if (statsA && statsB) {
        const time = Math.floor(this.simulationA.simulationTime);
        if (time > 0 && time % 2 === 0 && 
            (this.chartData.labels.length === 0 || 
             this.chartData.labels[this.chartData.labels.length - 1] !== time)) {
          this.chartData.labels.push(time);
          this.chartData.speedA.push(statsA.avgSpeed);
          this.chartData.speedB.push(statsB.avgSpeed);
          this.chartData.queueA.push(statsA.queueLength);
          this.chartData.queueB.push(statsB.queueLength);
          
          if (this.chartData.labels.length > 30) {
            this.chartData.labels.shift();
            this.chartData.speedA.shift();
            this.chartData.speedB.shift();
            this.chartData.queueA.shift();
            this.chartData.queueB.shift();
          }
          
          this.updateChart();
        }
      }
      
      return { statsA, statsB };
    }
    
    updateChart() {
      if (!this.chart) return;
      
      this.chart.data.labels = this.chartData.labels;
      this.chart.data.datasets[0].data = this.chartData.speedA;
      this.chart.data.datasets[1].data = this.chartData.speedB;
      this.chart.update();
    }
    
    start() {
      this.isRunning = true;
      this.lastTime = performance.now() / 1000;
      
      if (this.simulationA) {
        this.simulationA.start();
      }
      if (this.simulationB) {
        this.simulationB.start();
      }
    }
    
    pause() {
      this.isRunning = false;
      if (this.simulationA) this.simulationA.pause();
      if (this.simulationB) this.simulationB.pause();
    }
    
    reset() {
      this.isRunning = false;
      this.chartData = {
        labels: [],
        speedA: [],
        speedB: [],
        queueA: [],
        queueB: []
      };
      
      if (this.simulationA) this.simulationA.reset();
      if (this.simulationB) this.simulationB.reset();
      
      if (this.chart) {
        this.chart.data.labels = [];
        this.chart.data.datasets[0].data = [];
        this.chart.data.datasets[1].data = [];
        this.chart.update();
      }
    }
  }
  
  let mainSimulation = null;
  let comparisonManager = null;
  let currentMode = 'single';
  let animationFrameId = null;
  
  function initMainSimulation() {
    const canvas = document.getElementById('trafficCanvas');
    if (!canvas) return;
    
    mainSimulation = new TrafficSimulation(canvas, {
      redLightDuration: 10,
      greenLightDuration: 10,
      trafficDensity: 30,
      accidentChance: 0.02
    });
  }
  
  function initComparisonManager() {
    comparisonManager = new ComparisonManager();
    comparisonManager.init();
  }
  
  function gameLoop() {
    if (currentMode === 'single' && mainSimulation) {
      const currentTime = performance.now() / 1000;
      
      if (mainSimulation.isRunning) {
        const dt = Math.min(currentTime - mainSimulation.lastTime, 0.1);
        mainSimulation.lastTime = currentTime;
        
        const stats = mainSimulation.update(dt);
        if (stats) {
          updateSingleStatsUI(stats);
        }
      }
      
      mainSimulation.render();
      updateAccidentIndicator();
      
    } else if (currentMode === 'comparison' && comparisonManager) {
      const result = comparisonManager.update();
      if (result) {
        updateComparisonStatsUI(result.statsA, result.statsB);
      }
    }
    
    animationFrameId = requestAnimationFrame(gameLoop);
  }
  
  function updateSingleStatsUI(stats) {
    const avgSpeedEl = document.getElementById('avgSpeed');
    const queueLengthEl = document.getElementById('queueLength');
    const carCountEl = document.getElementById('carCount');
    const simTimeEl = document.getElementById('simTime');
    
    if (avgSpeedEl) avgSpeedEl.textContent = `${stats.avgSpeed} km/h`;
    if (queueLengthEl) queueLengthEl.textContent = `${stats.queueLength} 辆`;
    if (carCountEl) carCountEl.textContent = `${stats.carCount} 辆`;
    if (simTimeEl && mainSimulation) {
      simTimeEl.textContent = `${Math.floor(mainSimulation.simulationTime)} 秒`;
    }
  }
  
  function updateComparisonStatsUI(statsA, statsB) {
    const avgSpeedA = document.getElementById('avgSpeedA');
    const avgSpeedB = document.getElementById('avgSpeedB');
    const queueLengthA = document.getElementById('queueLengthA');
    const queueLengthB = document.getElementById('queueLengthB');
    const carCountA = document.getElementById('carCountA');
    const carCountB = document.getElementById('carCountB');
    
    if (avgSpeedA) avgSpeedA.textContent = `${statsA.avgSpeed} km/h`;
    if (avgSpeedB) avgSpeedB.textContent = `${statsB.avgSpeed} km/h`;
    if (queueLengthA) queueLengthA.textContent = `${statsA.queueLength} 辆`;
    if (queueLengthB) queueLengthB.textContent = `${statsB.queueLength} 辆`;
    if (carCountA) carCountA.textContent = `${statsA.carCount} 辆`;
    if (carCountB) carCountB.textContent = `${statsB.carCount} 辆`;
  }
  
  function updateAccidentIndicator() {
    const indicator = document.getElementById('accidentIndicator');
    const accidentStatus = document.getElementById('accidentStatus');
    const accidentStat = document.getElementById('accidentStat');
    
    if (!mainSimulation) return;
    
    const hasAccidents = mainSimulation.accidents.length > 0;
    
    if (indicator) {
      indicator.style.display = hasAccidents ? 'block' : 'none';
    }
    
    if (accidentStatus) {
      accidentStatus.textContent = hasAccidents ? '有事故' : '无事故';
      accidentStatus.style.color = hasAccidents ? '#e74c3c' : '#27ae60';
    }
    
    if (accidentStat) {
      accidentStat.classList.remove('hidden');
    }
  }
  
  function switchMode(mode) {
    currentMode = mode;
    
    const singleContainer = document.getElementById('singleModeContainer');
    const comparisonContainer = document.getElementById('comparisonModeContainer');
    const singleStats = document.getElementById('singleStats');
    const comparisonStats = document.getElementById('comparisonStats');
    const comparisonControls = document.getElementById('comparisonControls');
    const comparisonChartContainer = document.getElementById('comparisonChartContainer');
    
    const tabs = document.querySelectorAll('.mode-tab');
    tabs.forEach(tab => {
      tab.classList.toggle('active', tab.dataset.mode === mode);
    });
    
    if (mode === 'single') {
      if (singleContainer) singleContainer.classList.remove('hidden');
      if (comparisonContainer) comparisonContainer.classList.add('hidden');
      if (singleStats) singleStats.classList.remove('hidden');
      if (comparisonStats) comparisonStats.classList.add('hidden');
      if (comparisonControls) comparisonControls.classList.add('hidden');
      if (comparisonChartContainer) comparisonChartContainer.classList.add('hidden');
      
      if (comparisonManager) comparisonManager.pause();
      
    } else if (mode === 'comparison') {
      if (singleContainer) singleContainer.classList.add('hidden');
      if (comparisonContainer) comparisonContainer.classList.remove('hidden');
      if (singleStats) singleStats.classList.add('hidden');
      if (comparisonStats) comparisonStats.classList.remove('hidden');
      if (comparisonControls) comparisonControls.classList.remove('hidden');
      if (comparisonChartContainer) comparisonChartContainer.classList.remove('hidden');
      
      if (mainSimulation) mainSimulation.pause();
      
      if (!comparisonManager) {
        initComparisonManager();
      }
    }
  }
  
  function setupEventListeners() {
    const modeTabs = document.querySelectorAll('.mode-tab');
    modeTabs.forEach(tab => {
      tab.addEventListener('click', () => {
        switchMode(tab.dataset.mode);
      });
    });
    
    const roadPresetSelect = document.getElementById('roadPreset');
    if (roadPresetSelect) {
      roadPresetSelect.addEventListener('change', (e) => {
        const presetName = e.target.value;
        if (mainSimulation) {
          mainSimulation.setRoadPreset(presetName);
        }
        
        const preset = RoadPresets[presetName];
        const presetInfo = document.getElementById('presetInfo');
        if (presetInfo && preset) {
          presetInfo.textContent = preset.description;
        }
      });
    }
    
    const redLightSlider = document.getElementById('redLightDuration');
    const greenLightSlider = document.getElementById('greenLightDuration');
    const trafficDensitySlider = document.getElementById('trafficDensity');
    const accidentChanceSlider = document.getElementById('accidentChance');
    
    if (redLightSlider) {
      redLightSlider.addEventListener('input', (e) => {
        const value = parseInt(e.target.value);
        if (mainSimulation) {
          mainSimulation.config.redLightDuration = value;
        }
        const valueEl = document.getElementById('redLightValue');
        if (valueEl) valueEl.textContent = `${value} 秒`;
      });
    }
    
    if (greenLightSlider) {
      greenLightSlider.addEventListener('input', (e) => {
        const value = parseInt(e.target.value);
        if (mainSimulation) {
          mainSimulation.config.greenLightDuration = value;
        }
        const valueEl = document.getElementById('greenLightValue');
        if (valueEl) valueEl.textContent = `${value} 秒`;
      });
    }
    
    if (trafficDensitySlider) {
      trafficDensitySlider.addEventListener('input', (e) => {
        const value = parseInt(e.target.value);
        if (mainSimulation) {
          mainSimulation.config.trafficDensity = value;
        }
        const valueEl = document.getElementById('trafficDensityValue');
        if (valueEl) valueEl.textContent = `${value} 辆/分钟`;
      });
    }
    
    if (accidentChanceSlider) {
      accidentChanceSlider.addEventListener('input', (e) => {
        const value = parseInt(e.target.value);
        if (mainSimulation) {
          mainSimulation.config.accidentChance = value / 100;
        }
        const valueEl = document.getElementById('accidentChanceValue');
        if (valueEl) valueEl.textContent = `${value}% / 分钟`;
      });
    }
    
    const startBtn = document.getElementById('startBtn');
    const pauseBtn = document.getElementById('pauseBtn');
    const resetBtn = document.getElementById('resetBtn');
    
    if (startBtn) {
      startBtn.addEventListener('click', () => {
        if (currentMode === 'single' && mainSimulation) {
          mainSimulation.start();
        }
      });
    }
    
    if (pauseBtn) {
      pauseBtn.addEventListener('click', () => {
        if (currentMode === 'single' && mainSimulation) {
          mainSimulation.pause();
        }
      });
    }
    
    if (resetBtn) {
      resetBtn.addEventListener('click', () => {
        if (currentMode === 'single' && mainSimulation) {
          mainSimulation.reset();
          updateSingleStatsUI({ avgSpeed: 0, queueLength: 0, carCount: 0 });
        }
      });
    }
    
    const triggerAccidentBtn = document.getElementById('triggerAccidentBtn');
    const clearAccidentBtn = document.getElementById('clearAccidentBtn');
    
    if (triggerAccidentBtn) {
      triggerAccidentBtn.addEventListener('click', () => {
        if (mainSimulation) {
          mainSimulation.triggerAccident();
        }
      });
    }
    
    if (clearAccidentBtn) {
      clearAccidentBtn.addEventListener('click', () => {
        if (mainSimulation) {
          mainSimulation.clearAccident();
        }
      });
    }
    
    const strategyARed = document.getElementById('strategyARed');
    const strategyBRed = document.getElementById('strategyBRed');
    const startComparisonBtn = document.getElementById('startComparisonBtn');
    const resetComparisonBtn = document.getElementById('resetComparisonBtn');
    
    if (strategyARed) {
      strategyARed.addEventListener('input', (e) => {
        const value = parseInt(e.target.value);
        if (comparisonManager) {
          comparisonManager.setStrategyA(value, value);
        }
        const valueEl = document.getElementById('strategyARedValue');
        if (valueEl) valueEl.textContent = `${value} 秒`;
      });
    }
    
    if (strategyBRed) {
      strategyBRed.addEventListener('input', (e) => {
        const value = parseInt(e.target.value);
        if (comparisonManager) {
          comparisonManager.setStrategyB(value, value);
        }
        const valueEl = document.getElementById('strategyBRedValue');
        if (valueEl) valueEl.textContent = `${value} 秒`;
      });
    }
    
    if (startComparisonBtn) {
      startComparisonBtn.addEventListener('click', () => {
        if (comparisonManager) {
          if (comparisonManager.isRunning) {
            comparisonManager.pause();
            startComparisonBtn.textContent = '继续对比';
            startComparisonBtn.classList.remove('btn-warning');
            startComparisonBtn.classList.add('btn-primary');
          } else {
            comparisonManager.start();
            startComparisonBtn.textContent = '暂停对比';
            startComparisonBtn.classList.remove('btn-primary');
            startComparisonBtn.classList.add('btn-warning');
          }
        }
      });
    }
    
    if (resetComparisonBtn) {
      resetComparisonBtn.addEventListener('click', () => {
        if (comparisonManager) {
          comparisonManager.reset();
          if (startComparisonBtn) {
            startComparisonBtn.textContent = '开始对比';
            startComparisonBtn.classList.remove('btn-warning');
            startComparisonBtn.classList.add('btn-primary');
          }
          updateComparisonStatsUI(
            { avgSpeed: 0, queueLength: 0, carCount: 0 },
            { avgSpeed: 0, queueLength: 0, carCount: 0 }
          );
        }
      });
    }
  }
  
  async function loadHistoricalData() {
    try {
      const response = await fetch('/api/stats');
      const data = await response.json();
      
      const historicalDiv = document.getElementById('historicalData');
      if (data.length === 0) {
        historicalDiv.innerHTML = '<p style="color: #7f8c8d; text-align: center; padding: 1rem;">暂无历史数据</p>';
        return;
      }
      
      let html = '';
      for (const record of data.slice(0, 10)) {
        const time = new Date(record.timestamp).toLocaleString('zh-CN', {
          month: '2-digit',
          day: '2-digit',
          hour: '2-digit',
          minute: '2-digit'
        });
        html += `
          <div class="history-item">
            <span class="history-time">${time}</span>
            <span class="history-values">${record.avg_speed} km/h | ${record.queue_length} 辆</span>
          </div>
        `;
      }
      historicalDiv.innerHTML = html;
    } catch (err) {
      console.error('加载历史数据失败:', err);
    }
  }
  
  function init() {
    initMainSimulation();
    setupEventListeners();
    loadHistoricalData();
    setInterval(loadHistoricalData, 10000);
    
    if (mainSimulation) {
      mainSimulation.lastTime = performance.now() / 1000;
    }
    
    gameLoop();
  }
  
  init();
});
