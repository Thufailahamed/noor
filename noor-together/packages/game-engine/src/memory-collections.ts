import { memorySymbols } from './content';
const tagged = (prefix: string, names: string[]) => names.map(name => `${prefix}:${name}`);
const pets=tagged('pet',['fennec fox','lop bunny','ginger cat','puppy','hamster','hedgehog','turtle','parakeet','squirrel','lamb','duckling','guinea pig']);
const blooms=tagged('flower',['rose','tulip','daisy','sunflower','jasmine','lavender','lotus','orchid','peony','marigold','iris','bluebell']);
const architecture=tagged('architecture',['archway','courtyard door','mosaic fountain','geometric window','gazebo','column','ceramic tile','carved screen','balcony','olive planter','arch bridge','mosaic bench']);
const travel=tagged('travel',['suitcase','camera','compass','passport','minibus','airplane','sailboat','hiking boots','map','mountain','beach umbrella','balloon']);
const ocean=tagged('ocean',['sea turtle','tropical fish','dolphin','seahorse','starfish','seashell','coral','octopus','crab','jellyfish','pearl oyster','whale']);
const forest=tagged('forest',['deer','red fox','owl','squirrel','hedgehog','badger','rabbit','bear cub','woodpecker','raccoon','chipmunk','butterfly']);
const festive=tagged('festive',['gold lantern','crescent ornament','ceramic star','date bowl','tea pot','gift box','patterned cushion','flower garland','baklava plate','moon cookie','bunting','tea cup']);
const meals=tagged('food',['breakfast','pizza','fruit','tea','pasta','cupcake','dinner','iftar','eid']);
const plants=tagged('garden',['rose','olive','tulip','lavender','daisy','jasmine']);
export const memoryCollections=[
  { title:'Dream Home', symbols:[...memorySymbols] },
  { title:'Cozy Pets', symbols:pets },
  { title:'Beautiful Flowers', symbols:blooms },
  { title:'Arabian Architecture', symbols:architecture },
  { title:'Travel Adventures', symbols:travel },
  { title:'Kitchen Objects', symbols:['teapot','bowl','basket','vase',...meals] },
  { title:'Ocean Life', symbols:ocean },
  { title:'Forest Animals', symbols:forest },
  { title:'Ramadan Lanterns', symbols:festive },
  { title:'Eid Decorations', symbols:[...festive.slice(4),...meals.slice(5),'lantern','frame'] },
  { title:'Botanical Garden', symbols:[...plants,...blooms.slice(6)] },
  { title:'Anniversary Memories', symbols:[...travel.slice(0,4),...festive.slice(4,8),...meals.slice(0,4)] },
] as const;
