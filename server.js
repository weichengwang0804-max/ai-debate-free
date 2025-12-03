const express = require('express');
const cors = require('cors');
const axios = require('axios');
const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static('public')); // 前端靜態檔

// HF DialoGPT-medium 免費推理 endpoint（無 Key、無限調用）
const HF_URL = 'https://api-inference.huggingface.co/models/microsoft/DialoGPT-medium';

async function askHF(prompt) {
  // 第一次呼叫可能冷啟動 10-30s，HF 會回 503 + estimated_time
  const maxTry = 3;
  for (let i = 0; i < maxTry; i++) {
    try {
      const { data } = await axios.post(HF_URL, {
        inputs: prompt,
        parameters: { temperature: 0.8, max_length: 150 }
      }, { headers: { 'Content-Type': 'application/json' } });
      // data 是陣列，取第一個物件的 generated_text
      return data[0].generated_text || '…我詞窮了';
    } catch (e) {
      if (e.response?.status === 503 && i < maxTry - 1) {
        await new Promise(r => setTimeout(r, e.response.data.estimated_time * 1000));
        continue;
      }
      return '（HF 模型暈倒中）';
    }
  }
}

// SSE 路由
app.post('/debate', async (req, res) => {
  const { messages, character } = req.body;
  // 把歷史拼成字串餵給 DialoGPT
  const prompt = messages.map(m => m.content).join('\n') + `\n${character}：`;

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.flushHeaders();

  const answer = await askHF(prompt);
  // 模擬 OpenAI SSE 格式，前端不用改
  const lines = answer.split('');
  let i = 0;
  const timer = setInterval(() => {
    if (i < lines.length) {
      res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: lines[i] } }] })}\n\n`);
      i++;
    } else {
      res.write('data: [DONE]\n\n');
      clearInterval(timer);
      res.end();
    }
  }, 30); // 30ms 一個字，像打字效果
});

// 健康檢查（Render 需要）
app.get('/health', (_, res) => res.send('OK'));

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log('AI-Debate free running on', PORT));