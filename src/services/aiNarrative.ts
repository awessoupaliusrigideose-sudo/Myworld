import { Citizen, ReconnectionReport, WorldState } from '../types/world';
import { simulateOfflineYears } from '../simulation/engine';

export async function askCitizenDialogue(
  world: WorldState,
  citizen: Citizen,
  playerMessage: string
): Promise<string> {
  const village = citizen.villageId ? world.villages.find((v) => v.id === citizen.villageId) : undefined;
  const civ = citizen.civId ? world.civilizations.find((c) => c.id === citizen.civId) : undefined;

  const response = await fetch('/api/gemini/dialogue', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      worldName: world.name,
      year: world.year,
      season: world.season,
      playerMessage: playerMessage.slice(0, 500),
      citizen: {
        name: citizen.name,
        familyName: citizen.familyName,
        age: citizen.age,
        profession: citizen.profession,
        personality: citizen.personality,
        emotion: citizen.emotion,
        ambition: citizen.ambition,
        opinion: citizen.opinion,
        memories: citizen.memories.slice(-6).map((m) => `An ${m.year}: ${m.text}`),
        villageName: village?.name,
        civName: civ?.name,
        era: civ?.era,
        government: civ?.government,
      },
    }),
  });

  const data = (await response.json()) as { reply?: string; error?: string };
  if (!response.ok || !data.reply) {
    throw new Error(data.error || 'Impossible de contacter ce citoyen pour le moment.');
  }
  return data.reply;
}

export async function generateDocumentaryChronicle(
  world: WorldState,
  focusTitle?: string
): Promise<string> {
  const population = world.citizens.filter((c) => c.alive).length;
  const civilizations = world.civilizations.slice(0, 12).map((civ) => ({
    name: civ.name,
    government: civ.government,
    era: civ.era,
    population: world.citizens.filter((c) => c.alive && c.civId === civ.id).length,
    religionName: civ.religionName,
  }));
  const events = world.events
    .slice(-18)
    .map((e) => ({ year: e.year, title: e.title, description: e.description }));

  const response = await fetch('/api/gemini/chronicle', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      worldName: world.name,
      year: world.year,
      population,
      focusTitle,
      civilizations,
      events,
    }),
  });

  const data = (await response.json()) as { narrative?: string; error?: string };
  if (!response.ok || !data.narrative) {
    throw new Error(data.error || 'Impossible de générer la chronique documentaire.');
  }
  return data.narrative;
}

export async function runOfflineSimulation(
  world: WorldState,
  realMinutesAway: number
): Promise<{ world: WorldState; report: ReconnectionReport }> {
  // 1 real minute away = ~1 simulated year (capped at 120 years per reconnection)
  const yearsToSimulate = Math.min(120, Math.floor(realMinutesAway));
  if (yearsToSimulate <= 0) {
    return {
      world,
      report: {
        worldName: world.name,
        realMinutesAway: Math.round(realMinutesAway),
        yearsSimulated: 0,
        previousYear: Math.floor(world.year),
        newYear: Math.floor(world.year),
        births: 0,
        deaths: 0,
        villagesFounded: 0,
        newMilestones: [],
        highlights: [],
      },
    };
  }

  try {
    const response = await fetch('/api/simulate-offline', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        world,
        yearsToSimulate,
        realMinutesAway,
      }),
    });
    if (response.ok) {
      const data = (await response.json()) as { world: WorldState; report: ReconnectionReport };
      return data;
    }
  } catch {
    // Fallback to shared deterministic headless engine if backend is unreachable
  }

  const report = simulateOfflineYears(world, yearsToSimulate, realMinutesAway);
  return { world, report };
}
