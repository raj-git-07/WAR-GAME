import { BattlefieldId, EnvTime, PlayerUnitType } from '../types';

export interface CampaignLevel {
  number: number;
  title: string;
  codename: string;
  mapId: BattlefieldId;
  envTime: EnvTime;
  startUnit: PlayerUnitType;
  briefing: string;
  intelTarget: number;
  radarTarget: number;
  rescueTarget: number;
  killTarget: number;
  rewardScore: number;
  enemySoldiers: number;
  enemyTanks: number;
  enemyApcs: number;
  enemyTrucks: number;
  enemyHelis: number;
  civilianCars: number;
  pedestrians: number;
}

export const CAMPAIGN_LEVELS: CampaignLevel[] = [
  {
    number: 1,
    title: 'OPERATION SHADOW GATE',
    codename: 'CID CASE #01 · BORDER INTEL',
    mapId: 'monsoon',
    envTime: 'day',
    startUnit: 'soldier',
    briefing: 'Recover 2 encrypted briefcases near the border bridge & clear hostile guards. Protect local civilians!',
    intelTarget: 2,
    radarTarget: 0,
    rescueTarget: 1,
    killTarget: 4,
    rewardScore: 1000,
    enemySoldiers: 5,
    enemyTanks: 1,
    enemyApcs: 1,
    enemyTrucks: 1,
    enemyHelis: 0,
    civilianCars: 6,
    pedestrians: 10,
  },
  {
    number: 2,
    title: 'CROSSROADS INFILTRATION',
    codename: 'CID CASE #02 · CITY OPERATION',
    mapId: 'urban',
    envTime: 'day',
    startUnit: 'soldier',
    briefing: 'Navigate busy city traffic & pedestrians. Gather 3 evidence briefcases, rescue the informant & stop the syndicate!',
    intelTarget: 3,
    radarTarget: 0,
    rescueTarget: 1,
    killTarget: 6,
    rewardScore: 1500,
    enemySoldiers: 7,
    enemyTanks: 0,
    enemyApcs: 2,
    enemyTrucks: 1,
    enemyHelis: 0,
    civilianCars: 10,
    pedestrians: 18,
  },
  {
    number: 3,
    title: 'BLACK CONVOY',
    codename: 'CID CASE #03 · DESERT INTERCEPT',
    mapId: 'desert',
    envTime: 'day',
    startUnit: 'tank',
    briefing: 'Command the Arjun-X MBT across sunset dunes! Destroy 2 radar towers & neutralize hostile armor.',
    intelTarget: 1,
    radarTarget: 2,
    rescueTarget: 0,
    killTarget: 7,
    rewardScore: 2200,
    enemySoldiers: 5,
    enemyTanks: 3,
    enemyApcs: 2,
    enemyTrucks: 2,
    enemyHelis: 1,
    civilianCars: 6,
    pedestrians: 8,
  },
  {
    number: 4,
    title: 'MIDNIGHT EXTRACTION',
    codename: 'CID CASE #04 · NIGHT STEALTH',
    mapId: 'midnight',
    envTime: 'night',
    startUnit: 'soldier',
    briefing: 'Under cover of darkness, sabotage 3 comms radars, recover 2 intel cases & extract the undercover agent.',
    intelTarget: 2,
    radarTarget: 3,
    rescueTarget: 1,
    killTarget: 8,
    rewardScore: 3000,
    enemySoldiers: 8,
    enemyTanks: 2,
    enemyApcs: 2,
    enemyTrucks: 1,
    enemyHelis: 1,
    civilianCars: 5,
    pedestrians: 8,
  },
  {
    number: 5,
    title: 'THUNDER FINALE',
    codename: 'CID CASE #05 · FULL SHOWDOWN',
    mapId: 'urban',
    envTime: 'night',
    startUnit: 'helicopter',
    briefing: 'Night showdown in the city! Destroy 3 radar relays, collect 3 black-box cases, rescue 2 hostages & clear all hostiles.',
    intelTarget: 3,
    radarTarget: 3,
    rescueTarget: 2,
    killTarget: 10,
    rewardScore: 5000,
    enemySoldiers: 8,
    enemyTanks: 3,
    enemyApcs: 2,
    enemyTrucks: 2,
    enemyHelis: 2,
    civilianCars: 8,
    pedestrians: 12,
  },
];
