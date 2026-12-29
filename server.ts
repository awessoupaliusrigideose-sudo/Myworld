import express from 'express';
import type { Request, Response } from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';
import { simulateOfflineYears } from './src/simulation/engine.ts';
import type { WorldState } from './src/types/world.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const app = express();

app.use(express.json({ limit: '2mb' }));

// Shared Gemini client utility (server-side only)
function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

const DialogueRequestSchema = z.object({
  worldName: z.string().min(1).max(80),
  year: z.number().min(0).max(1000000),
  season: z.string().min(1).max(20),
  playerMessage: z.string().min(1).max(500),
  citizen: z.object({
    name: z.string().min(1).max(80),
    familyName: z.string().min(1).max(80),
    age: z.number().min(0).max(200),
    profession: z.string().min(1).max(40),
    personality: z.array(z.string().max(40)).max(6),
    emotion: z.string().min(1).max(40),
    ambition: z.string().max(200),
    opinion: z.string().max(200),
    memories: z.array(z.string().max(240)).max(10),
    villageName: z.string().max(80).optional(),
    civName: z.string().max(80).optional(),
    era: z.string().max(60).optional(),
    government: z.string().max(60).optional(),
  }),
});

const ChronicleRequestSchema = z.object({
  worldName: z.string().min(1).max(80),
  year: z.number().min(0).max(1000000),
  population: z.number().min(0).max(1000000),
  focusTitle: z.string().max(120).optional(),
  civilizations: z
    .array(
      z.object({
        name: z.string().max(80),
        government: z.string().max(60),
        era: z.string().max(60),
        population: z.number().min(0),
        religionName: z.string().max(80),
      })
    )
    .max(20),
  events: z
    .array(
      z.object({
        year: z.number(),
        title: z.string().max(120),
        description: z.string().max(320),
      })
    )
    .max(25),
});

const OfflineSimSchema = z.object({
  world: z.any(),
  yearsToSimulate: z.number().min(0).max(250),
  realMinutesAway: z.number().min(0).max(1000000),
});

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({
    ok: true,
    narrativeReady: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'),
  });
});

app.post('/api/gemini/dialogue', async (req: Request, res: Response) => {
  const parsed = DialogueRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Données de dialogue invalides.', details: parsed.error.flatten() });
    return;
  }

  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({
      error: 'La clé Gemini API n’est pas configurée dans Settings > Secrets.',
    });
    return;
  }

  const { worldName, year, season, playerMessage, citizen } = parsed.data;
  const systemInstruction = `Tu incarnes ${citizen.name} ${citizen.familyName}, un(e) habitant(e) vivant(e) de ${citizen.age} ans dans le monde "${worldName}" (${season}, an ${Math.floor(year)}).
Profession : ${citizen.profession}.
Émotion actuelle : ${citizen.emotion}.
Personnalité : ${citizen.personality.join(', ')}.
Ambition : ${citizen.ambition}.
Opinion : ${citizen.opinion}.
Communauté : ${citizen.villageName ?? 'Indépendant(e)'} — Civilisation : ${citizen.civName ?? 'Peuple libre'} (${citizen.era ?? 'Âge de la Pierre'}, régime ${citizen.government ?? 'Tribale'}).
Souvenirs récents : ${citizen.memories.length > 0 ? citizen.memories.join(' | ') : 'Aucun souvenir marquant pour le moment.'}
Réponds en français, à la première personne, en 2 à 4 phrases vivantes, cohérentes avec ton âge, ton métier, ton époque et tes souvenirs. Ne brise jamais le personnage et n'utilise pas de jargon technique.`;

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction: systemInstruction,
      input: playerMessage,
      generation_config: {
        thinking_level: 'low',
      },
      store: false,
    });

    const reply = interaction.output_text?.trim();
    if (!reply) {
      res.status(502).json({ error: 'Aucune réponse générée par le narrateur.' });
      return;
    }
    res.json({ reply });
  } catch (err: unknown) {
    console.error('Gemini dialogue error:', err);
    const status = typeof err === 'object' && err !== null && 'status' in err ? Number((err as { status: unknown }).status) : 500;
    if (status === 429) {
      res.status(429).json({
        error: 'Quota Gemini dépassé. Vous pouvez sélectionner une clé facturable dans Settings > Secrets.',
      });
      return;
    }
    res.status(500).json({ error: 'Erreur lors de la génération du dialogue avec Gemini.' });
  }
});

app.post('/api/gemini/chronicle', async (req: Request, res: Response) => {
  const parsed = ChronicleRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Données de chronique invalides.' });
    return;
  }

  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({
      error: 'La clé Gemini API n’est pas configurée dans Settings > Secrets.',
    });
    return;
  }

  const { worldName, year, population, focusTitle, civilizations, events } = parsed.data;
  const civSummary = civilizations
    .map((c) => `- ${c.name} (${c.government}, ${c.era}, ${c.population} hab., foi : ${c.religionName})`)
    .join('\n');
  const evtSummary = events
    .map((e) => `- An ${e.year} : ${e.title} — ${e.description}`)
    .join('\n');

  const prompt = `Rédige un court récit documentaire historique en français (environ 130 à 190 mots) sur l'histoire réelle du monde "${worldName}" jusqu'à l'an ${Math.floor(year)} (${population} habitants).${focusTitle ? ` Mets particulièrement en lumière : ${focusTitle}.` : ''}

Civilisations présentes :
${civSummary || 'Aucune civilisation établie.'}

Événements enregistrés par le moteur :
${evtSummary || 'Les premiers pionniers explorent encore ce monde vierge.'}

Style : narrateur de documentaire historique sobre, évocateur et factuel. N'invente aucun événement contradictoire avec la chronologie fournie. Deux ou trois paragraphes fluides.`;

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction: 'Tu es l’historien-narrateur de Genesis World. Tu écris des chroniques documentaires immersives fondées exclusivement sur les faits réels de la simulation.',
      input: prompt,
      generation_config: {
        thinking_level: 'low',
      },
      store: false,
    });

    const narrative = interaction.output_text?.trim();
    if (!narrative) {
      res.status(502).json({ error: 'Chronique vide retournée par le modèle.' });
      return;
    }
    res.json({ narrative });
  } catch (err: unknown) {
    console.error('Gemini chronicle error:', err);
    const status = typeof err === 'object' && err !== null && 'status' in err ? Number((err as { status: unknown }).status) : 500;
    if (status === 429) {
      res.status(429).json({
        error: 'Quota Gemini dépassé. Vous pouvez vérifier votre clé dans Settings > Secrets.',
      });
      return;
    }
    res.status(500).json({ error: 'Erreur lors de la rédaction de la chronique historique.' });
  }
});

app.post('/api/simulate-offline', (req: Request, res: Response) => {
  const parsed = OfflineSimSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Requête de simulation hors ligne invalide.' });
    return;
  }

  const candidate = parsed.data.world as WorldState | undefined;
  if (
    !candidate ||
    !Array.isArray(candidate.tiles) ||
    !Array.isArray(candidate.citizens) ||
    !Array.isArray(candidate.villages) ||
    !Array.isArray(candidate.civilizations) ||
    !candidate.counters ||
    typeof candidate.width !== 'number' ||
    typeof candidate.height !== 'number'
  ) {
    res.status(400).json({ error: 'Structure de monde incomplète pour la simulation hors ligne.' });
    return;
  }

  try {
    const report = simulateOfflineYears(
      candidate,
      parsed.data.yearsToSimulate,
      parsed.data.realMinutesAway
    );
    res.json({ world: candidate, report });
  } catch (err) {
    console.error('Offline sim error:', err);
    res.status(500).json({ error: 'Échec de la simulation hors ligne.' });
  }
});

async function startServer() {
  const distDir = path.resolve(__dirname, 'dist');
  const hasDist = fs.existsSync(path.resolve(distDir, 'index.html'));
  const isDev =
    process.env.NODE_ENV === 'development' ||
    process.env.npm_lifecycle_event === 'dev';
  const isProd = process.env.NODE_ENV === 'production' || (hasDist && !isDev);

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  } else {
    console.error('Production dist directory missing at:', distDir);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Genesis World server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
