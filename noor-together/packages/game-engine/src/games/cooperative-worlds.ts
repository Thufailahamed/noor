import { z } from 'zod';
import { shuffle } from '../rng';
import { GameError, type GameDefinition, type GameInfo, type Pair } from '../types';

const info = (key:string,title:string,tagline:string,category:GameInfo['category']):GameInfo=>({key,version:1,title,tagline,category,modes:['sync','async'],minPlayers:2,maxPlayers:2,estimatedMinutes:7,cooperative:true,reward:{coins:15,xp:8}});
const levelConfig=(max:number)=>z.object({level:z.number().int().min(0).max(max).default(0)});
function configOf<T>(schema:z.ZodType<T>,raw:unknown):T{const r=schema.safeParse(raw??{});if(!r.success)throw new GameError('invalid_config','Choose a valid challenge');return r.data;}

const flowers=[
  {id:'rose',name:'Rose',symbol:'✿',color:'#D894A9'},
  {id:'olive',name:'Olive',symbol:'❋',color:'#8EAB76'},
  {id:'tulip',name:'Tulip',symbol:'❀',color:'#E6AA86'},
  {id:'lavender',name:'Lavender',symbol:'✧',color:'#BCA9CF'},
  {id:'daisy',name:'Daisy',symbol:'☼',color:'#EBD49A'},
  {id:'jasmine',name:'Jasmine',symbol:'✦',color:'#EFE0BC'},
];
const gardens=[
  {title:'Spring garden',targets:{tulip:2,daisy:2,lavender:1}},
  {title:'Rose courtyard',targets:{rose:3,olive:1,jasmine:1}},
  {title:'Peaceful olive garden',targets:{olive:3,lavender:1,daisy:1}},
  {title:'Butterfly garden',targets:{lavender:2,tulip:2,jasmine:1}},
  {title:'Moonlight flowers',targets:{jasmine:3,lavender:2}},
  {title:'Anniversary garden',targets:{rose:3,tulip:1,daisy:1}},
];
const gardenConfig=levelConfig(gardens.length-1);
const gardenAction=z.discriminatedUnion('type',[
  z.object({type:z.literal('plant'),index:z.number().int().min(0).max(15),flower:z.string().max(20)}),
  z.object({type:z.literal('water'),index:z.number().int().min(0).max(15)}),
  z.object({type:z.literal('remove'),index:z.number().int().min(0).max(15)}),
  z.object({type:z.literal('finish')}),
]);
interface Plant{flower:string;watered:boolean}
interface GardenState{players:Pair;level:number;beds:(Plant|null)[];done:boolean}
function gardenReady(s:GardenState){return Object.entries(gardens[s.level]!.targets).every(([id,n])=>s.beds.filter(p=>p?.flower===id&&p.watered).length>=n);}
export const gardenTogether:GameDefinition<GardenState,z.infer<typeof gardenAction>,z.infer<typeof gardenConfig>>={
  info:{...info('garden-together','Garden Together','Plant a flowering garden and water it together.','creative'),levels:gardens.map((g,id)=>({id,title:g.title}))},
  parseConfig:raw=>configOf(gardenConfig,raw),actionSchema:gardenAction,
  init:(players,c)=>({players,level:c.level,beds:Array<Plant|null>(16).fill(null),done:false}),
  turn:()=>null,
  validate(s,_,a){
    if(a.type==='finish')return gardenReady(s)?null:'Plant and water all required flowers first';
    const plant=s.beds[a.index];
    if(a.type==='plant')return plant?'Choose an empty bed':flowers.some(f=>f.id===a.flower)?null:'That flower does not exist';
    if(a.type==='water')return !plant?'Plant a flower first':plant.watered?'This flower is already watered':null;
    return plant?null:'There is no flower here';
  },
  apply(s,_,a){if(a.type==='finish')return {...s,done:true};const beds=[...s.beds];beds[a.index]=a.type==='plant'?{flower:a.flower,watered:false}:a.type==='water'?{...beds[a.index]!,watered:true}:null;return {...s,beds};},
  isComplete:s=>s.done,
  view:s=>({garden:gardens[s.level],beds:s.beds,flowers,ready:gardenReady(s)}),
  outcome:s=>({scores:Object.fromEntries(s.players.map(p=>[p,s.beds.filter(b=>b?.watered).length])),cooperative:true,rounds:1,highlights:[`${gardens[s.level]!.title} is blooming!`,`${s.beds.filter(b=>b?.watered).length} watered flowers.`]}),
};

const treasureObjects=[
  {id:'key',name:'Brass key',symbol:'⚿',color:'#DBB36F'},
  {id:'rose',name:'Rose',symbol:'✿',color:'#D49BAB'},
  {id:'cup',name:'Tea cup',symbol:'☕',color:'#ACCFCA'},
  {id:'book',name:'Book',symbol:'▤',color:'#ACB9D8'},
  {id:'star',name:'Golden star',symbol:'★',color:'#EDCA77'},
  {id:'gem',name:'Blue gem',symbol:'◆',color:'#84B9D2'},
  {id:'letter',name:'Sealed letter',symbol:'✉',color:'#E5B9BA'},
  {id:'lantern',name:'Lantern',symbol:'✦',color:'#DDA873'},
  {id:'shell',name:'Sea shell',symbol:'◈',color:'#DDC39D'},
  {id:'leaf',name:'Olive leaf',symbol:'❋',color:'#A8C28B'},
  {id:'clock',name:'Clock',symbol:'◷',color:'#CEAD83'},
  {id:'bell',name:'Little bell',symbol:'♢',color:'#C8A4C9'},
];
const treasureScenes=['Cozy living room','Beautiful garden','Arabian marketplace','Peaceful library','Forest cottage','Beachside house','Mountain retreat','Anniversary room'];
const treasureConfig=levelConfig(treasureScenes.length-1);
const treasureAction=z.discriminatedUnion('type',[
  z.object({type:z.literal('find'),index:z.number().int().min(0).max(11),target:z.string().max(20)}),
  z.object({type:z.literal('hint'),target:z.string().max(20)}),
]);
interface TreasureState{players:Pair;level:number;cards:string[];targets:string[];found:string[];hint:boolean;misses:number}
export const treasureHunt:GameDefinition<TreasureState,z.infer<typeof treasureAction>,z.infer<typeof treasureConfig>>={
  info:{...info('treasure-hunt','Treasure Hunt','Explore an illustrated room and discover the requested hidden objects.','puzzle'),levels:treasureScenes.map((title,id)=>({id,title}))},
  parseConfig:raw=>configOf(treasureConfig,raw),actionSchema:treasureAction,
  init:(players,c,seed)=>{const cards=shuffle(treasureObjects.map(o=>o.id),seed);return{players,level:c.level,cards,targets:shuffle(cards,seed^981).slice(0,6),found:[],hint:false,misses:0};},
  turn:()=>null,
  validate(s,_,a){if(a.target!==s.targets[s.found.length])return 'Your partner has moved to another treasure';return a.type==='hint'&&s.hint?'The clue is already visible':null;},
  apply(s,_,a){if(a.type==='hint')return {...s,hint:true};if(s.cards[a.index]!==a.target)return {...s,misses:s.misses+1};return {...s,found:[...s.found,a.target],hint:false};},
  isComplete:s=>s.found.length===s.targets.length,
  view:s=>({scene:treasureScenes[s.level],cards:s.cards.map(id=>treasureObjects.find(o=>o.id===id)),target:treasureObjects.find(o=>o.id===s.targets[s.found.length]),found:s.found,misses:s.misses,hintIndex:s.hint?s.cards.indexOf(s.targets[s.found.length]!):null,total:s.targets.length}),
  outcome:s=>({scores:Object.fromEntries(s.players.map(p=>[p,s.found.length])),cooperative:true,rounds:s.found.length,highlights:[`All ${s.found.length} treasures discovered!`]}),
};

const escapeScenes=[
  {title:'The missing garden key',clue:'The gardener left the key near the third rose. Look in the flower basket.',objects:['Flower basket','Clock','Sealed letter'],answer:0,puzzle:'The note says: two roses plus three roses. What number opens the lock?',options:['4','5','6'],correct:1,final:'Which object opens the garden gate?',items:['Key','Clock','Cup'],solution:0},
  {title:'The secret library',clue:'A bookmark inside the book holds the clue.',objects:['Clock','Book','Cup'],answer:1,puzzle:'Order the numbers from smallest to largest: 3, 1, 2.',options:['231','312','123'],correct:2,final:'What lets you retrieve the hidden letter?',items:['Lantern','Bookmark','Flower'],solution:1},
  {title:'The anniversary surprise',clue:'A small message sits inside the sealed letter.',objects:['Vase','Clock','Sealed letter'],answer:2,puzzle:'Complete the pattern: heart, star, heart, star, …',options:['Heart','Moon','Star'],correct:0,final:'Choose the decoration mentioned in the message.',items:['Ribbon','Key','Cup'],solution:0},
  {title:'The hidden letter',clue:'A note is tucked behind the round clock.',objects:['Clock','Vase','Cup'],answer:0,puzzle:'If the clock shows four o’clock, which number is the hour hand on?',options:['12','4','6'],correct:1,final:'What lets you open the sealed box?',items:['Cup','Flower','Key'],solution:2},
  {title:'The forgotten recipe',clue:'The recipe was left in the kitchen drawer.',objects:['Book','Drawer','Vase'],answer:1,puzzle:'A basket has four apples. Add two. How many?',options:['6','5','8'],correct:0,final:'Which item will hold the ingredients?',items:['Key','Bowl','Bookmark'],solution:1},
  {title:'The mystery of the old clock',clue:'Check the little chest for a clockmaker’s note.',objects:['Cup','Vase','Chest'],answer:2,puzzle:'Complete the sequence: 2, 4, 6, …',options:['7','10','8'],correct:2,final:'Choose what belongs in the clock.',items:['Rose','Clock hand','Cup'],solution:1},
];
const escapeConfig=levelConfig(escapeScenes.length-1);
const escapeAction=z.discriminatedUnion('type',[
  z.object({type:z.literal('choose'),stage:z.number().int().min(0).max(2),choice:z.number().int().min(0).max(2)}),
  z.object({type:z.literal('hint'),stage:z.number().int().min(0).max(2)}),
]);
interface EscapeState{players:Pair;level:number;stage:number;hint:boolean;attempts:number;inventory:string[]}
export const escapeRoom:GameDefinition<EscapeState,z.infer<typeof escapeAction>,z.infer<typeof escapeConfig>>={
  info:{...info('escape-room','Couples Escape Room','Uncover peaceful mysteries by following clues and unlocking puzzles.','puzzle'),levels:escapeScenes.map((g,id)=>({id,title:g.title}))},
  parseConfig:raw=>configOf(escapeConfig,raw),actionSchema:escapeAction,
  init:(players,c)=>({players,level:c.level,stage:0,hint:false,attempts:0,inventory:[]}),
  turn:()=>null,
  validate:(s,_,a)=>a.stage!==s.stage?'The mystery has moved on':a.type==='hint'&&s.hint?'The hint is already showing':null,
  apply(s,_,a){const scene=escapeScenes[s.level]!;if(a.type==='hint')return {...s,hint:true};const answer=[scene.answer,scene.correct,scene.solution][s.stage];if(a.choice!==answer)return {...s,attempts:s.attempts+1};return {...s,stage:s.stage+1,hint:false,inventory:[...s.inventory,[scene.objects[scene.answer]!, 'Unlocked code', scene.items[scene.solution]!][s.stage]!]};},
  isComplete:s=>s.stage===3,
  view:s=>{const scene=escapeScenes[s.level]!;const options=[scene.objects,scene.options,scene.items][s.stage];const answer=[scene.answer,scene.correct,scene.solution][s.stage];return{title:scene.title,stage:s.stage,prompt:[scene.clue,scene.puzzle,scene.final][s.stage],choices:options,inventory:s.inventory,attempts:s.attempts,hint:s.hint?options?.[answer!]:null};},
  outcome:s=>({scores:Object.fromEntries(s.players.map(p=>[p,3])),cooperative:true,rounds:3,highlights:[`${escapeScenes[s.level]!.title} solved together.`,`${s.attempts} extra attempts.`]}),
};

const cafeOrders=[
  {title:'Mint tea and biscuits',ingredients:['tea','mint','biscuit']},
  {title:'Coffee and pistachio cake',ingredients:['coffee','pistachio','cake']},
  {title:'Rose lemonade',ingredients:['lemon','rose','water']},
  {title:'Hot cocoa and cupcake',ingredients:['cocoa','milk','cupcake']},
  {title:'Date milk and pastry',ingredients:['dates','milk','pastry']},
  {title:'Herbal tea and honey cake',ingredients:['tea','honey','cake']},
];
const stockNames=[...new Set(cafeOrders.flatMap(o=>o.ingredients))];
const cafeConfig=z.object({orders:z.union([z.literal(3),z.literal(4),z.literal(5)]).default(3)});
const cafeAction=z.discriminatedUnion('type',[
  z.object({type:z.literal('prepare'),ingredient:z.string().max(24),order:z.number().int().min(0)}),
  z.object({type:z.literal('restock'),ingredient:z.string().max(24)}),
  z.object({type:z.literal('serve'),order:z.number().int().min(0)}),
]);
interface CafeState{players:Pair;orders:number[];index:number;prepared:string[];stock:Record<string,number>;coins:number;next:0|1}
export const cozyCafe:GameDefinition<CafeState,z.infer<typeof cafeAction>,z.infer<typeof cafeConfig>>={
  info:info('cozy-cafe','Cozy Café','Prepare little orders and manage your shared virtual pantry.','creative'),
  parseConfig:raw=>configOf(cafeConfig,raw),actionSchema:cafeAction,
  init:(players,c,seed)=>({players,orders:shuffle(cafeOrders.map((_,i)=>i),seed).slice(0,c.orders),index:0,prepared:[],stock:Object.fromEntries(stockNames.map(n=>[n,1])),coins:5,next:0}),
  turn:s=>s.players[s.next],
  validate(s,_,a){
    const order=cafeOrders[s.orders[s.index]!]!;
    if(a.type==='restock')return !order.ingredients.includes(a.ingredient)||s.prepared.includes(a.ingredient)?'Restock an ingredient needed for this order':s.stock[a.ingredient]!>0?'That ingredient is already available':s.coins<1?'Serve an order to earn virtual coins':null;
    if(a.order!==s.index)return 'The order has moved on';
    if(a.type==='serve')return order.ingredients.every(i=>s.prepared.includes(i))?null:'Prepare all ingredients first';
    return !order.ingredients.includes(a.ingredient)||s.prepared.includes(a.ingredient)?'Choose a required ingredient':s.stock[a.ingredient]!<1?'Restock this ingredient first':null;
  },
  apply(s,_,a){
    const next=s.next===0?1:0;
    if(a.type==='restock')return {...s,next,coins:s.coins-1,stock:{...s.stock,[a.ingredient]:s.stock[a.ingredient]!+1}};
    if(a.type==='serve')return {...s,next,index:s.index+1,prepared:[],coins:s.coins+3};
    return {...s,next,prepared:[...s.prepared,a.ingredient],stock:{...s.stock,[a.ingredient]:s.stock[a.ingredient]!-1}};
  },
  isComplete:s=>s.index===s.orders.length,
  view:(s,viewer)=>({order:cafeOrders[s.orders[s.index]!],index:s.index,total:s.orders.length,prepared:s.prepared,stock:s.stock,coins:s.coins,yourTurn:s.players[s.next]===viewer}),
  outcome:s=>({scores:Object.fromEntries(s.players.map(p=>[p,s.orders.length])),cooperative:true,rounds:s.orders.length,highlights:[`${s.orders.length} cozy orders served.`,`${s.coins} virtual pantry coins remaining.`]}),
};

const projectPlans=[
  {title:'Miniature cottage',tiles:['foundation','wall','wall','window','door','roof','roof','flower','path']},
  {title:'Garden pavilion',tiles:['foundation','pillar','pillar','roof','roof','bench','flower','flower','path']},
  {title:'Decorative fountain',tiles:['foundation','stone','stone','fountain','flower','flower','path','path','bench']},
  {title:'Reading corner',tiles:['foundation','wall','window','shelf','bench','roof','flower','path','path']},
  {title:'Flower greenhouse',tiles:['foundation','window','window','pillar','roof','flower','flower','path','path']},
];
const buildConfig=levelConfig(projectPlans.length-1);
const buildAction=z.discriminatedUnion('type',[
  z.object({type:z.literal('place'),index:z.number().int().min(0).max(8),piece:z.string().max(24)}),
  z.object({type:z.literal('remove'),index:z.number().int().min(0).max(8)}),
]);
interface BuildState{players:Pair;level:number;placed:(string|null)[]}
export const buildTogether:GameDefinition<BuildState,z.infer<typeof buildAction>,z.infer<typeof buildConfig>>={
  info:{...info('build-together','Build Together','Assemble a miniature structure by matching its blueprint.','creative'),levels:projectPlans.map((p,id)=>({id,title:p.title}))},
  parseConfig:raw=>configOf(buildConfig,raw),actionSchema:buildAction,
  init:(players,c)=>({players,level:c.level,placed:Array<string|null>(9).fill(null)}),
  turn:()=>null,
  validate(s,_,a){const plan=projectPlans[s.level]!;if(a.type==='remove')return s.placed[a.index]&&a.index!==0?null:'The foundation stays in place';if(s.placed[a.index])return 'This slot is occupied';if(a.index!==0&&!s.placed[0])return 'Lay the foundation first';return plan.tiles[a.index]===a.piece?null:'Choose the piece that matches this blueprint slot';},
  apply(s,_,a){const placed=[...s.placed];placed[a.index]=a.type==='place'?a.piece:null;return {...s,placed};},
  isComplete:s=>s.placed.every(Boolean),
  view:s=>({project:projectPlans[s.level],placed:s.placed,parts:[...new Set(projectPlans[s.level]!.tiles)]}),
  outcome:s=>({scores:Object.fromEntries(s.players.map(p=>[p,s.placed.length])),cooperative:true,rounds:1,highlights:[`${projectPlans[s.level]!.title} completed together!`]}),
};
