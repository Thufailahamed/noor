import { Button, Chip, covers, gardenArt, Row, Stack, Surface, Text } from '@noor-together/ui';
import { useState } from 'react';
import { Image, ImageBackground, Pressable, ScrollView, View } from 'react-native';
import type { GameProps } from './use-session';

function Header({id,title,subtitle}:{id:string;title:string;subtitle:string}){
  return <Row gap={14}><Image source={covers[id]} accessible={false} style={{width:100,height:100,borderRadius:20}}/><View style={{flex:1,justifyContent:'center',gap:5}}><Text variant="headline">{title}</Text><Text muted>{subtitle}</Text></View></Row>;
}
type Flower={id:string;name:string;symbol:string;color:string};
export function GardenTogether({s,send,sending}:GameProps){
  const v=s.view as {garden:{title:string;targets:Record<string,number>};beds:({flower:string;watered:boolean}|null)[];flowers:Flower[];ready:boolean};
  const [tool,setTool]=useState<string>('rose');
  return <Stack gap={16}>
    <Header id="garden-together" title={v.garden.title} subtitle="Grow and water your little garden."/>
    <Text variant="headline">Seeds and tools</Text>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{gap:8}}>{v.flowers.map(f=><Pressable key={f.id} accessibilityRole="button" accessibilityState={{selected:tool===f.id}} onPress={()=>setTool(f.id)} style={{minWidth:90,padding:12,backgroundColor:f.color,borderRadius:14,borderWidth:tool===f.id?3:1,borderColor:'#6F7155'}}><Image source={gardenArt[f.id]} style={{width:44,height:44,alignSelf:'center'}} accessible={false}/><Text color="#3C4034" center>{f.name}</Text></Pressable>)}</ScrollView>
    <Row gap={8} wrap><Chip label="Watering can" selected={tool==='water'} onPress={()=>setTool('water')}/><Chip label="Clear bed" selected={tool==='remove'} onPress={()=>setTool('remove')}/></Row>
    <View style={{padding:10,gap:7,backgroundColor:'#6E8F61',borderRadius:24}}>
      {Array.from({length:4},(_,row)=><Row key={row} gap={7}>{Array.from({length:4},(_,col)=>{
        const index=row*4+col,plant=v.beds[index],f=v.flowers.find(f=>f.id===plant?.flower);
        return <Pressable key={index} accessibilityRole="button" accessibilityLabel={plant?`${f?.name}, ${plant.watered?'watered':'needs water'}`:`Empty bed ${index+1}`} disabled={sending} onPress={()=>void send(tool==='water'?{type:'water',index}:tool==='remove'?{type:'remove',index}:{type:'plant',index,flower:tool})} style={{flex:1,aspectRatio:1,borderRadius:14,backgroundColor:plant?.watered?'#D9E7BB':'#C2A582',borderColor:plant?.watered?'#E7F4D0':'#8F7358',borderWidth:2,alignItems:'center',justifyContent:'center'}}>
          {f?<Image source={gardenArt[f.id]} accessible={false} style={{width:'78%',height:'78%'}} resizeMode="contain"/>:<Text color="#8E7359">·</Text>}{plant?.watered?<Text color="#47704B" variant="caption">✓</Text>:null}
        </Pressable>;
      })}</Row>)}
    </View>
    <Surface tone="primarySoft"><Stack gap={5}><Text variant="headline">Garden goals</Text>{Object.entries(v.garden.targets).map(([id,n])=><Text key={id}>{v.flowers.find(f=>f.id===id)?.name}: {v.beds.filter(p=>p?.flower===id&&p.watered).length}/{n}</Text>)}</Stack></Surface>
    <Text muted center>Choose a seed or tool, then tap a garden bed.</Text>
    <Button label="Finish garden" disabled={sending||!v.ready} onPress={()=>void send({type:'finish'})}/>
  </Stack>;
}
type Treasure={id:string;name:string;symbol:string;color:string};
export function TreasureHunt({s,send,sending}:GameProps){
  const v=s.view as {scene:string;cards:Treasure[];target:Treasure;found:string[];misses:number;hintIndex:number|null;total:number};
  return <Stack gap={16}>
    <Header id="treasure-hunt" title={v.scene} subtitle={`${v.found.length} of ${v.total} treasures found`}/>
    <Surface tone="accentSoft"><Row gap={12}><View style={{width:56,height:56,borderRadius:14,backgroundColor:v.target.color,alignItems:'center',justifyContent:'center'}}><Text color="#493F35" style={{fontSize:30}}>{v.target.symbol}</Text></View><View style={{flex:1,justifyContent:'center'}}><Text muted>Find this treasure</Text><Text variant="headline">{v.target.name}</Text></View></Row></Surface>
    <ImageBackground source={covers['treasure-hunt']} accessible={false} imageStyle={{borderRadius:24}} style={{padding:12,gap:7,borderRadius:24,overflow:'hidden'}}>
      {Array.from({length:4},(_,row)=><Row key={row} gap={7}>{Array.from({length:3},(_,col)=>{
        const index=row*3+col,o=v.cards[index]!,found=v.found.includes(o.id);
        return <Pressable key={index} accessibilityRole="button" accessibilityLabel={o.name} disabled={sending||found} onPress={()=>void send({type:'find',index,target:v.target.id})} style={{flex:1,aspectRatio:1,borderRadius:14,backgroundColor:o.color,opacity:found?.38:.92,alignItems:'center',justifyContent:'center',borderWidth:v.hintIndex===index?4:1,borderColor:v.hintIndex===index?'#FFFFFF':'#584C3D55'}}>
          <Text color="#493F35" style={{fontSize:34}}>{found?'✓':o.symbol}</Text><Text color="#493F35" variant="caption" center>{o.name}</Text>
        </Pressable>;
      })}</Row>)}
    </ImageBackground>
    <Button label="Show a clue" variant="outline" disabled={sending||v.hintIndex!==null} onPress={()=>void send({type:'hint',target:v.target.id})}/>
    <Text muted center>Explore together. There is no time limit.</Text>
  </Stack>;
}
export function EscapeRoom({s,send,sending}:GameProps){
  const v=s.view as {title:string;stage:number;prompt:string;choices:string[];inventory:string[];attempts:number;hint:string|null};
  return <Stack gap={16}>
    <Header id="escape-room" title={v.title} subtitle={`Clue ${v.stage+1} of 3`}/>
    <Image source={covers['escape-room']} accessible={false} style={{width:180,height:180,alignSelf:'center',borderRadius:22}}/>
    <View style={{backgroundColor:'#675581',padding:22,borderRadius:22,gap:10}}><Text variant="caption" color="#EADBAE">THE MYSTERY</Text><Text color="#FFFFFF" variant="headline">{v.prompt}</Text></View>
    {v.choices.map((choice,i)=><Button key={choice} label={choice} variant="outline" disabled={sending} onPress={()=>void send({type:'choose',stage:v.stage,choice:i})}/>)}
    {v.hint?<Surface tone="accentSoft"><Text>Hint: {v.hint}</Text></Surface>:<Button label="Unlock a hint" variant="tertiary" disabled={sending} onPress={()=>void send({type:'hint',stage:v.stage})}/>}
    <Surface><Text variant="headline">Your shared inventory</Text><Row gap={8} wrap>{v.inventory.map(item=><View key={item} style={{backgroundColor:'#E8DEED',padding:10,borderRadius:10}}><Text color="#544568">✦ {item}</Text></View>)}</Row>{!v.inventory.length?<Text muted>Look for the first clue.</Text>:null}</Surface>
  </Stack>;
}
const ingredientSymbols:Record<string,string>={tea:'☕',mint:'❋',biscuit:'◈',coffee:'☕',pistachio:'❋',cake:'♢',lemon:'🍋',rose:'✿',water:'◌',cocoa:'☕',milk:'◉',cupcake:'♧',dates:'◈',pastry:'◇',honey:'✦'};
export function CozyCafe({s,send,sending,partnerName}:GameProps){
  const v=s.view as {order:{title:string;ingredients:string[]};index:number;total:number;prepared:string[];stock:Record<string,number>;coins:number;yourTurn:boolean};
  return <Stack gap={16}>
    <Header id="cozy-cafe" title="The little café" subtitle={`Order ${v.index+1} of ${v.total} · ${v.coins} pantry coins`}/>
    <View style={{backgroundColor:'#AE7663',borderRadius:24,overflow:'hidden',padding:18,gap:12}}>
      <Text variant="caption" color="#FCE9C9" center>ORDER TICKET</Text><Text variant="headline" color="#FFFFFF" center>{v.order.title}</Text>
      <Row gap={8}>{v.order.ingredients.map(i=><View key={i} style={{flex:1,aspectRatio:1,borderRadius:14,backgroundColor:v.prepared.includes(i)?'#C8D9B5':'#F5E4C6',justifyContent:'center',alignItems:'center',gap:4}}><Text color="#695041" style={{fontSize:30}}>{v.prepared.includes(i)?'✓':ingredientSymbols[i]??'✧'}</Text><Text color="#695041" center variant="caption">{i}</Text></View>)}</Row>
    </View>
    <Text variant="headline">Pantry counter</Text>
    {v.order.ingredients.map(i=><Surface key={i}><Row gap={10}><View style={{flex:1,justifyContent:'center'}}><Text variant="body">{ingredientSymbols[i]??'✦'} {i}</Text><Text muted variant="caption">{v.stock[i]??0} in pantry</Text></View>{v.prepared.includes(i)?<Text>✓ Ready</Text>:<Button label={v.stock[i]?`Prepare ${i}`:`Restock ${i} · 1`} disabled={sending||!v.yourTurn} variant="outline" size="sm" onPress={()=>void send(v.stock[i]?{type:'prepare',ingredient:i,order:v.index}:{type:'restock',ingredient:i})}/>}</Row></Surface>)}
    <Button label="Serve the order" disabled={sending||!v.yourTurn||v.prepared.length!==v.order.ingredients.length} onPress={()=>void send({type:'serve',order:v.index})}/>
    <Text muted center>{v.yourTurn?'Your turn behind the counter.':`Waiting for ${partnerName}.`}</Text>
  </Stack>;
}
const partSymbols:Record<string,string>={foundation:'▰',wall:'▦',window:'⊞',door:'▯',roof:'△',flower:'✿',path:'▧',pillar:'║',bench:'═',stone:'●',fountain:'❂',shelf:'▤'};
export function BuildTogether({s,send,sending}:GameProps){
  const v=s.view as {project:{title:string;tiles:string[]};placed:(string|null)[];parts:string[]};
  const [selected,setSelected]=useState('foundation');
  return <Stack gap={16}>
    <Header id="build-together" title={v.project.title} subtitle={`${v.placed.filter(Boolean).length} of 9 parts placed`}/>
    <View style={{padding:10,gap:6,backgroundColor:'#4C7889',borderRadius:24}}>
      {Array.from({length:3},(_,row)=><Row gap={6} key={row}>{Array.from({length:3},(_,col)=>{
        const index=row*3+col,part=v.project.tiles[index]!,placed=v.placed[index];
        return <Pressable key={index} accessibilityRole="button" accessibilityLabel={`${part} slot, ${placed?'filled':'empty'}`} disabled={sending||!!placed} onPress={()=>void send({type:'place',index,piece:selected})} style={{flex:1,aspectRatio:1,borderRadius:12,backgroundColor:placed?'#D8BA8E':'#477184',borderWidth:2,borderColor:placed?'#F2DFBA':'#99B5BE',alignItems:'center',justifyContent:'center',gap:5}}>
          <Text color={placed?'#6B4C36':'#D5E7EC'} style={{fontSize:34}}>{partSymbols[part]}</Text><Text color={placed?'#6B4C36':'#D5E7EC'} variant="caption">{part}</Text>{placed?<Text color="#5B744C" variant="caption">✓</Text>:null}
        </Pressable>;
      })}</Row>)}
    </View>
    <Text variant="headline">Workshop pieces</Text>
    <Row gap={8} wrap>{v.parts.map(part=><Pressable key={part} accessibilityRole="button" accessibilityState={{selected:part===selected}} onPress={()=>setSelected(part)} style={{minWidth:90,padding:12,borderRadius:14,borderWidth:part===selected?3:1,borderColor:'#927956',backgroundColor:'#E8D1A7'}}><Text color="#5A4934" center>{partSymbols[part]} {part}</Text></Pressable>)}</Row>
    <Text muted center>Place the foundation first, then match each piece to its blueprint slot.</Text>
  </Stack>;
}
