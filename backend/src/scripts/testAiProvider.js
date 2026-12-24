import { aiService } from '../services/ai/aiService.js';

async function run() {
  const status = aiService.getStatus();
  console.log('AI Provider Status:', JSON.stringify(status, null, 2));

  if (!status.authConfigured) {
    console.error(
      '\n[NOT CONFIGURED] GEMINI_API_KEY is missing. Copy backend/.env.example to backend/.env and add your local Google AI Studio key.'
    );
    process.exit(1);
  }

  console.log('\nTesting provider connectivity...');
  const result = await aiService.testConnectivity();
  console.log('Connectivity Result:', JSON.stringify(result, null, 2));

  if (!result.generationTested) {
    console.log(
      '\nNext step: Copy one of the discovered generateContent model IDs above into AI_MODEL in backend/.env and run `npm run test:ai` again.'
    );
  }
}

run().catch((error) => {
  console.error('\nAI Connectivity Test Failed:', error.message);
  if (error.code) console.error('Error Code:', error.code);
  process.exit(1);
});
