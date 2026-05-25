const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = 3005;

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const DB_FILE = path.join(__dirname, 'traffic-db.json');

function initDB() {
  if (!fs.existsSync(DB_FILE)) {
    const initialData = {
      trafficStats: []
    };
    fs.writeFileSync(DB_FILE, JSON.stringify(initialData, null, 2));
    console.log('数据库文件已创建');
  }
}

function readDB() {
  try {
    const data = fs.readFileSync(DB_FILE, 'utf-8');
    return JSON.parse(data);
  } catch (err) {
    console.error('读取数据库失败:', err.message);
    return { trafficStats: [] };
  }
}

function writeDB(data) {
  try {
    fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2));
  } catch (err) {
    console.error('写入数据库失败:', err.message);
  }
}

initDB();

app.get('/api/stats', (req, res) => {
  const db = readDB();
  const stats = db.trafficStats
    .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp))
    .slice(0, 50);
  res.json(stats);
});

app.post('/api/stats', (req, res) => {
  const { avg_speed, queue_length, red_light_duration, green_light_duration, traffic_density } = req.body;
  
  const db = readDB();
  const newStat = {
    id: db.trafficStats.length + 1,
    timestamp: new Date().toISOString(),
    avg_speed,
    queue_length,
    red_light_duration,
    green_light_duration,
    traffic_density
  };
  
  db.trafficStats.push(newStat);
  writeDB(db);
  
  res.json({ id: newStat.id, status: 'success' });
});

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`服务器运行在 http://localhost:${PORT}`);
  console.log('数据库文件:', DB_FILE);
});
