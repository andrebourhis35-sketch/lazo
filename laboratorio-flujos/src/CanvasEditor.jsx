// Frame adapted from Astryx 0.7.16's canvas-editor template (Meta, MIT).
// LAZO content, workflow behavior and styling are original to this prototype.
import { Fragment, memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Theme } from '@astryxdesign/core/theme';
import { Button } from '@astryxdesign/core/Button';
import { IconButton } from '@astryxdesign/core/IconButton';
import { Icon } from '@astryxdesign/core/Icon';
import { HStack, VStack, Layout, LayoutHeader, LayoutContent, LayoutFooter } from '@astryxdesign/core/Layout';
import { Section } from '@astryxdesign/core/Section';
import { Heading, Text } from '@astryxdesign/core/Text';
import { TextInput } from '@astryxdesign/core/TextInput';
import { TextArea } from '@astryxdesign/core/TextArea';
import { MultiSelector } from '@astryxdesign/core/MultiSelector';
import { Selector } from '@astryxdesign/core/Selector';
import { Drawer, DrawerHeader } from '@astryxdesign/core/Drawer';
import { ReactFlow, ReactFlowProvider, Background, BackgroundVariant, Controls, MiniMap, Panel, BaseEdge, EdgeLabelRenderer, getSmoothStepPath, Handle, Position, MarkerType, useNodesState, useEdgesState, useReactFlow, useUpdateNodeInternals } from '@xyflow/react';
import {entry,folded} from '../../app-crm/src/routing.js';
import { Ellipsis, ArrowLeft, CircleDollarSign, PackageCheck, ShoppingBag, Check, CheckCheck, CircleCheck, Clock3, Copy, GitBranch, Lightbulb, Maximize2, MessageCircle, Moon, MousePointer2, Pause, Play, Plus, RotateCcw, Save, Search, Settings2, ShieldCheck, Sun, Tag, Trash2, UserRound, Zap } from 'lucide-react';
import { lazoTheme } from './theme.js';
import { connectFlowsServer } from './server-client.mjs';
import {readWorkspaceTheme,saveWorkspaceTheme,themeKey} from '../../app-crm/public/workspace-theme.js';
import { BLOCKS, DRAFT_KEY, chainedWelcomeFlow, connectNodes, connectionProblem, createNode, digitalSaleFlow, exampleFlow, outputsFor, parseDraft, simulateFlow, summarizeNode, traversedEdgeIds, validateFlow } from './flow-model.mjs';

const ICONS = { trigger: Zap, message: MessageCircle, plan: ShoppingBag, charge: CircleDollarSign, confirm: ShieldCheck, deliver: PackageCheck, ai: Lightbulb, buttons: GitBranch, condition: GitBranch, wait: Clock3, reminder: Clock3, handoff: UserRound, back: ArrowLeft, tag: Tag, assign: UserRound, end: CircleCheck };
const COLORS = { trigger: 'var(--lazo-mint)', message: 'var(--lazo-sky)', plan: 'var(--lazo-mint)', charge: 'var(--lazo-mint)', confirm: 'var(--lazo-sky)', deliver: 'var(--lazo-sky)', ai: 'var(--lazo-mint)', buttons: 'var(--lazo-sky)', condition: 'var(--color-accent)', wait: 'var(--lazo-mint)', reminder: 'var(--lazo-mint)', handoff: 'var(--lazo-sky)', back: 'var(--lazo-sky)', tag: 'var(--lazo-sky)', assign: 'var(--lazo-mint)', end: 'var(--color-text-secondary)' };
const stroke = 'var(--lazo-stroke) solid var(--color-border)';
const styles = {
  app: { height: '100dvh', minHeight: '30rem', overflow: 'hidden', background: 'var(--color-background-surface)', color: 'var(--color-text-primary)' },
  main: { flex: 1, minHeight: 0, minWidth: 0, overflow: 'hidden' },
  brand: { width: '3rem', height: '2.25rem', objectFit: 'contain' },
  wordmark: { fontSize: '1.6rem', fontWeight: 800, lineHeight: 1 },
  status: { color: 'var(--lazo-mint)', fontSize: '.8125rem', fontWeight: 700 },
  eyebrow: { fontSize: '.6875rem', letterSpacing: '.12em', fontWeight: 800, color: 'var(--color-text-secondary)', textTransform: 'uppercase' },
  canvas: { height: '100%', minHeight: 0, position: 'relative', background: 'radial-gradient(ellipse at 55% 30%, var(--lazo-glow), transparent 60%), var(--lazo-canvas)', '--xy-edge-stroke-default': 'var(--color-border-emphasized)', '--xy-edge-stroke-width-default': 2, '--xy-background-color-default': 'transparent', '--xy-controls-button-background-color-default': 'var(--color-background-surface)', '--xy-controls-button-color-default': 'var(--color-text-primary)', '--xy-controls-button-border-color-default': 'var(--color-border)', '--xy-minimap-background-color-default': 'var(--color-background-surface)', '--xy-minimap-mask-background-color-default': 'var(--lazo-glow)' },
  node: { width: 'var(--lazo-node-width)', border: stroke, borderRadius: 'var(--lazo-radius)', background: 'linear-gradient(145deg, var(--color-background-surface), var(--lazo-node))', boxShadow: 'var(--lazo-shadow)', position: 'relative', overflow: 'visible', transition: 'box-shadow 160ms ease, border-color 160ms ease' },
  nodeSelected: { borderColor: 'var(--color-accent)', boxShadow: 'var(--lazo-selection-shadow)' },
  nodeRun: { borderColor: 'var(--lazo-mint)', boxShadow: 'var(--lazo-selection-shadow)' },
  iconWell: { width: '2.5rem', height: '2.5rem', flexShrink: 0, borderRadius: '.75rem', border: stroke, background: 'var(--lazo-highlight)', boxShadow: 'inset 0 .0625rem 0 rgba(255,255,255,.1), 0 .25rem .6rem rgba(0,0,0,.12)' },
  nodeLabel: { fontSize: '.875rem', fontWeight: 800, lineHeight: 1.4 },
  nodeBody: { fontSize: '.8125rem', lineHeight: 1.65, color: 'var(--color-text-secondary)', whiteSpace: 'pre-wrap' },
  handle: { width: '.65rem', height: '.65rem', border: '.125rem solid var(--lazo-canvas)', background: 'var(--color-accent)' },
  outputLabel: { position: 'absolute', insetInlineEnd: '1rem', fontSize: '.625rem', fontWeight: 800, color: 'var(--lazo-mint)' },
  paletteRow: { width: '100%', padding: 'var(--spacing-2)', borderRadius: 'var(--radius-element)', border: 'var(--lazo-stroke) solid transparent' },
  note: { background: 'var(--color-background-muted)', border: stroke, borderRadius: 'var(--radius-element)' },
  bubble: { padding: 'var(--spacing-4)', borderRadius: 'var(--radius-container) var(--radius-container) var(--radius-container) var(--spacing-1)', border: stroke, background: 'var(--lazo-highlight)', lineHeight: 1.8 },
  timeline: { borderInlineStart: '.125rem solid var(--color-border)', paddingInlineStart: 'var(--spacing-4)', marginInlineStart: 'var(--spacing-2)' },
};

function useMedia(query) {
  const [matches, setMatches] = useState(() => window.matchMedia(query).matches);
  useEffect(() => { const media = window.matchMedia(query); const update = () => setMatches(media.matches); media.addEventListener('change', update); update(); return () => media.removeEventListener('change', update); }, [query]);
  return matches;
}

function loadInitial() {
  try { const raw = localStorage.getItem(DRAFT_KEY); if (raw) return { flow: parseDraft(raw), restored: true, issue: '' }; }
  catch { return { flow: exampleFlow(), restored: false, issue: 'No se pudo leer el borrador guardado. Se abrió el ejemplo; puedes guardarlo de nuevo.' }; }
  return { flow: exampleFlow(), restored: false, issue: '' };
}

function Pill({ children, icon: Glyph = ShieldCheck }) {
  return <HStack gap={1.5} vAlign="center" style={styles.status}><Icon icon={Glyph} size="xsm" color="inherit" /><Text size="sm" color="inherit" weight="semibold">{children}</Text></HStack>;
}

const FlowNode = memo(function FlowNode({ id, data, selected }) {
  const updateNodeInternals = useUpdateNodeInternals();
  const choiceCount = data.choices?.length;
  useEffect(() => {
    if (choiceCount) updateNodeInternals(id);
  }, [id, choiceCount, updateNodeInternals]);
  const Glyph = ICONS[data.kind];
  return <VStack padding={4} gap={3} style={{ ...styles.node, ...(selected ? styles.nodeSelected : {}), ...(data.running ? styles.nodeRun : {}), ...(data.stopped ? {outline:'2px solid var(--color-text-danger, var(--color-text-primary))'} : {}) }}>
    {data.kind !== 'trigger' && <Handle type="target" position={Position.Left} style={styles.handle} />}
    <HStack gap={3} vAlign="center">
      <HStack hAlign="center" vAlign="center" style={{ ...styles.iconWell, color: COLORS[data.kind] }}><Icon icon={Glyph} size="md" color="inherit" /></HStack>
      <VStack gap={1} style={{ minWidth: 0 }}><Text style={styles.eyebrow}>{BLOCKS[data.kind].name}</Text><Text style={styles.nodeLabel}>{data.label}</Text></VStack>
      {data.running && <Icon icon={Check} size="sm" color="success" />}
      {data.stopped && <Text size="sm" weight="semibold">Revisar</Text>}
    </HStack>
    <Text as="p" maxLines={3} style={styles.nodeBody}>{data.kind === 'assign' && data.assigneeLabel ? data.assigneeLabel : summarizeNode(data)}</Text>
    {data.kind === 'condition' ? <>
      <Text style={{ ...styles.outputLabel, top: '40%' }}>SÍ</Text><Handle type="source" id="yes" position={Position.Right} style={{ ...styles.handle, top: '42%', background: 'var(--lazo-mint)' }} />
      <Text style={{ ...styles.outputLabel, top: '78%', color: 'var(--color-text-secondary)' }}>NO</Text><Handle type="source" id="no" position={Position.Right} style={{ ...styles.handle, top: '80%', background: 'var(--color-text-secondary)' }} />
    </> : data.kind === 'ai' ? <>
      <Text style={{ ...styles.outputLabel, top: '38%' }}>RESPONDIÓ</Text>
      <Handle type="source" id="answered" position={Position.Right} style={{ ...styles.handle, top: '42%' }} />
      <Text style={{ ...styles.outputLabel, top: '76%' }}>ASESOR</Text>
      <Handle type="source" id="handoff" position={Position.Right} style={{ ...styles.handle, top: '80%' }} />
    </> : data.kind === 'buttons' ? data.choices.map((choice,index) => {
      const top = (35 + index * (49 / (choiceCount - 1))) + '%';
      return <Fragment key={index}><Text style={{ ...styles.outputLabel, top }}>{index + 1}</Text><Handle type="source" id={'option-' + (index + 1)} position={Position.Right} style={{ ...styles.handle, top }} aria-label={choice || 'Botón ' + (index + 1)} /></Fragment>;
    }) : !['end','handoff','back'].includes(data.kind) && <Handle type="source" id="next" position={Position.Right} style={styles.handle} />}
  </VStack>;
});
const nodeTypes = { lazo: FlowNode };

function InsertEdge({id,data,markerEnd,style,...geometry}) {
  const [path,x,y]=getSmoothStepPath(geometry);
  return <>
    <BaseEdge id={id} path={path} markerEnd={markerEnd} style={style} />
    <EdgeLabelRenderer>
      <IconButton label="Insertar bloque en esta conexión" size="sm" icon={<Icon icon={Plus} size="xsm" />}
        className="nodrag nopan" style={{position:'absolute',left:0,top:0,transform:'translate(-50%, -50%) translate('+x+'px,'+y+'px)',pointerEvents:'all'}}
        onClick={event=>{event.stopPropagation();data.insert(id);}} />
    </EdgeLabelRenderer>
  </>;
}
const edgeTypes={insertable:InsertEdge};
const canInsert=kind=>kind!=='trigger'&&outputsFor({kind,choices:[]})[0]==='next';

function Palette({ onAdd, count, inserting = false }) {
  const [query, setQuery] = useState('');
  return <VStack gap={3} padding={1}>
    <VStack gap={1}><Heading level={4}>{inserting?'Insertar bloque':'Agregar bloque'}</Heading><Text color="secondary" size="sm">{inserting?'La conexión se ajustará automáticamente.':'Elige un bloque y conéctalo.'}</Text></VStack>
    <TextInput label="Buscar bloques" isLabelHidden type="search" startIcon={Search} value={query} onChange={setQuery} placeholder="Buscar un bloque…" hasClear />
    {['Venta','Pago','Entrega','Entrada','Conversación','Lógica','Acciones'].map(group => {
      const blocks = Object.entries(BLOCKS).filter(([kind, item]) => item.group === group && (!inserting||canInsert(kind)) && (item.name + item.description).toLocaleLowerCase('es').includes(query.toLocaleLowerCase('es')));
      if (!blocks.length) return null;
      return <VStack key={group} gap={2}><Text style={styles.eyebrow}>{group}</Text>{blocks.map(([kind, item]) => <Button key={kind} variant="ghost" width="100%" style={{ height: 'auto', minHeight: '3.25rem', padding: 'var(--spacing-2)' }} label={`Añadir ${item.name}`} isDisabled={count >= 80} onClick={() => onAdd(kind)}>
        <HStack gap={3} vAlign="center" width="100%" style={{ textAlign: 'start' }}><HStack hAlign="center" vAlign="center" style={{ ...styles.iconWell, width: '2.1rem', height: '2.1rem', color: COLORS[kind] }}><Icon icon={ICONS[kind]} size="sm" color="inherit" /></HStack><VStack gap={1} style={{ flex: 1, minWidth: 0 }}><Text size="sm" weight="semibold">{item.name}</Text><Text size="sm" color="secondary" style={{ fontSize: '.75rem', fontWeight: 400, whiteSpace: 'normal', lineHeight: 1.5 }}>{item.description}</Text></VStack><Icon icon={Plus} size="xsm" color="secondary" /></HStack>
      </Button>)}</VStack>;
    })}
    {!Object.values(BLOCKS).some(item => (item.name + item.description).toLocaleLowerCase('es').includes(query.toLocaleLowerCase('es'))) && <Text color="secondary" size="sm">No encontramos ese bloque.</Text>}
  </VStack>;
}

function OfferPicker({offers,onUpdate}) {
  const [query,setQuery]=useState('');
  if(!offers?.length)return null;
  const matching=offers.filter(offer=>[offer.name,offer.plan,offer.market,offer.currency].join(' ').toLowerCase().includes(query.trim().toLowerCase()));
  return <VStack gap={2}>
    <TextInput label="Buscar oferta en el catálogo" type="search" value={query} onChange={setQuery} hasClear />
    {matching.slice(0,6).map(offer=><Button key={offer.id} size="sm" variant="secondary"
      label={`${offer.name} · ${offer.plan} · ${offer.market} · ${offer.currency} ${(offer.cents/100).toFixed(2)}`}
      onClick={()=>onUpdate({value:offer.plan,sale:{product:offer.product,price:(offer.cents/100).toFixed(2),currency:offer.currency,link:offer.link,mode:offer.mode,previousPlan:'',name:offer.name,bonuses:offer.bonuses}})} />)}
    {!matching.length&&<Text size="sm" color="secondary">No hay ofertas con esa búsqueda.</Text>}
  </VStack>;
}

function Inspector({ info, node, onUpdate, onDuplicate, onDelete, members, offers, thirdButtonConnected }) {
  if (!node) return <VStack padding={4} gap={4}><Icon icon={MousePointer2} color="accent" size="lg" /><Heading level={4}>Cada bloque tiene una función</Heading><Text color="secondary">Selecciona uno en el lienzo para editar sus propiedades.</Text></VStack>;
  const { kind, label, value } = node.data;
  const field = { condition: 'El último mensaje del cliente contiene', wait: 'Tiempo en minutos', reminder: 'Minutos sin respuesta', tag: 'Nombre de la etiqueta', assign: 'Equipo o asesor' }[kind];
  return <VStack gap={5} padding={4}>
    <HStack gap={3} vAlign="center"><HStack hAlign="center" vAlign="center" style={{ ...styles.iconWell, color: COLORS[kind] }}><Icon icon={ICONS[kind]} color="inherit" size="md" /></HStack><VStack gap={1}><Text style={styles.eyebrow}>Propiedades</Text><Heading level={4}>{BLOCKS[kind].name}</Heading></VStack></HStack>
    <TextInput label="Nombre del bloque" value={label} onChange={next => onUpdate({ label: next.slice(0, 90) })} />
    {kind==='trigger'&&<ActivationFields data={node.data} onUpdate={onUpdate}/>}
    {info&&['message','deliver'].includes(kind)&&<Materials key={node.id} info={info} node={node} onUpdate={onUpdate}/>}
    {kind === 'message' ? <VStack gap={3}><TextArea label="Contenido del mensaje" value={value} onChange={next => onUpdate({ value: next.slice(0, 2000) })} rows={6} maxLength={2000} description="Personaliza el texto con el nombre del contacto." /><Button label="Insertar nombre del contacto" variant="secondary" size="sm" onClick={() => onUpdate({ value: (value + ' {{nombre}}').slice(0, 2000) })}>{'{{nombre}}'}</Button></VStack> : ['assign','handoff'].includes(kind) && members ? <VStack gap={2}><Text weight="semibold">Responsable de la empresa</Text>{members.map(member => <Button key={member.id} label={member.name} variant={value === member.id ? 'primary' : 'secondary'} onClick={() => onUpdate({ value: member.id })} />)}</VStack> : field && <TextInput label={field} value={value} inputMode={['wait','reminder'].includes(kind) ? 'numeric' : 'text'} onChange={next => onUpdate({ value: next.slice(0, kind === 'wait' ? 5 : 100) })} description={kind === 'trigger' ? 'La activación real requiere una palabra clave.' : kind === 'condition' ? 'La comparación ignora mayúsculas y tildes.' : kind === 'wait' ? 'Para envíos reales, usa de 1 a 1380 minutos dentro de la ventana de WhatsApp. En el simulador, el reloj avanza al instante.' : undefined} />}
    {kind === 'message' && <VStack gap={3}><Text style={styles.eyebrow}>Así lo verá el contacto</Text><VStack gap={2} style={styles.bubble}><Text as="p" size="sm" style={{ whiteSpace: 'pre-wrap', lineHeight: 1.8 }}>{value.replaceAll('{{nombre}}', 'Lucía') || 'Tu mensaje aparecerá aquí.'}</Text><HStack hAlign="end" gap={1} vAlign="center"><Text size="sm" color="secondary">Vista previa</Text><Icon icon={CheckCheck} size="xsm" color="accent" /></HStack></VStack></VStack>}
    {kind === 'plan' && <VStack gap={3}>
      <OfferPicker key={node.id} offers={offers} onUpdate={onUpdate} />
      <TextInput label="Código de producto" value={node.data.sale.product} onChange={next=>onUpdate({sale:{...node.data.sale,product:next.slice(0,50)}})} description="Usa el mismo código en los planes del mismo infoproducto. Ejemplo: recetas-rapidas." />
      <TextInput label="Nombre del plan" value={value} onChange={next=>onUpdate({value:next.slice(0,100)})} />
      <TextInput label={node.data.sale.mode==='gift'?'Aporte mínimo':'Importe'} value={node.data.sale.price} inputMode="decimal" onChange={next=>onUpdate({sale:{...node.data.sale,price:next.slice(0,12)}})} />
      <HStack gap={2} wrap="wrap">{['PEN','USD','EUR'].map(currency=><Button key={currency} label={currency} variant={node.data.sale.currency===currency?'primary':'secondary'} onClick={()=>onUpdate({sale:{...node.data.sale,currency}})} />)}</HStack>
      <TextInput label="Enlace HTTPS de entrega" value={node.data.sale.link} onChange={next=>onUpdate({sale:{...node.data.sale,link:next.slice(0,1500)}})} />
      <HStack gap={2} wrap="wrap">{[['prepaid','Pago anticipado'],['postpaid','Contra entrega'],['gift','Aporte voluntario']].map(([mode,title])=><Button key={mode} label={title} variant={node.data.sale.mode===mode?'primary':'secondary'} onClick={()=>onUpdate({sale:{...node.data.sale,mode}})} />)}</HStack>
      <TextInput label="Plan previo requerido (opcional)" value={node.data.sale.previousPlan} onChange={next=>onUpdate({sale:{...node.data.sale,previousPlan:next.slice(0,100)}})} description="Para vender una mejora, configura aquí el nombre exacto del plan anterior y cobra solo la diferencia." />
    </VStack>}
    {['charge','deliver'].includes(kind) && <TextArea label={kind==='charge'?'Instrucciones para pagar':'Texto de entrega'} value={value} rows={5} maxLength={2000} onChange={next=>onUpdate({value:next.slice(0,2000)})} description={kind==='charge'?'LAZO añade el importe y la moneda del plan.':'LAZO añade el enlace configurado en el plan.'} />}
    {kind==='confirm' && <TextInput label="Recordatorio de pago en minutos (opcional)" value={value} inputMode="numeric" onChange={next=>onUpdate({value:next.slice(0,4)})} description="Un recordatorio mientras no haya comprobante ni abono confirmado. Verifica el abono desde el chat." />}
    {kind === 'ai' && <VStack gap={3}>
      <TextArea label="Información del negocio" value={value} rows={7} maxLength={2000} onChange={next => onUpdate({ value: next.slice(0,2000) })} description="Incluye horarios, precios y respuestas frecuentes. Conecta la salida Asesor a Traspasar a asesor." />
      <Text size="sm" color="secondary">Habilita la IA en Ajustes de LAZO. La simulación no llama a OpenAI.</Text>
    </VStack>}
    {kind === 'reminder' && <Text size="sm" color="secondary">Conecta este bloque a un mensaje. Si el cliente responde, compra o interviene un asesor, el seguimiento se cancela.</Text>}
    {kind === 'handoff' && <Text size="sm" color="secondary">El asesor recibe el chat. Puede reanudar la automatización desde la conversación.</Text>}
    {kind === 'back' && <Text size="sm" color="secondary">Conecta la opción «Volver» de un submenú a este bloque.</Text>}
    {kind === 'buttons' && <VStack gap={3}>
      <TextArea label="Mensaje de bienvenida" rows={4} value={value} maxLength={1024} onChange={next => onUpdate({ value: next.slice(0, 1024) })} />
      {node.data.choices.map((choice,index) => <TextInput key={index} label={'Botón ' + (index + 1)} value={choice} onChange={next => onUpdate({ choices: node.data.choices.map((item,i) => i === index ? next.slice(0,20) : item) })} />)}
      {node.data.choices.length === 2
        ? <Button label="Añadir tercer botón" variant="secondary" onClick={() => onUpdate({ choices: [...node.data.choices, ''] })} />
        : <Button label="Quitar tercer botón" variant="secondary" isDisabled={thirdButtonConnected} onClick={() => onUpdate({ choices: node.data.choices.slice(0, 2) })} />}
      {thirdButtonConnected && <Text size="sm" color="secondary">Para quitar el tercer botón, desconecta primero su salida.</Text>}
      <Text size="sm" color="secondary">Conecta cada salida numerada. El flujo esperará hasta 24 horas a que el contacto toque un botón.</Text>
    </VStack>}
    {kind === 'condition' && <VStack padding={3} gap={3} style={styles.note}><Pill icon={GitBranch}>Dos caminos posibles</Pill><Text size="sm" color="secondary">Sí: el texto contiene la expresión indicada. No: continúa por la otra salida.</Text></VStack>}
    {kind === 'end' && <Text color="secondary" size="sm">El recorrido termina aquí. Este bloque no necesita una salida.</Text>}
    <VStack gap={2} style={{ borderBlockStart: stroke, paddingBlockStart: 'var(--spacing-4)' }}><Button label="Duplicar bloque" icon={<Icon icon={Copy} size="sm" />} onClick={onDuplicate} /><Button label="Eliminar bloque" variant="ghost" icon={<Icon icon={Trash2} size="sm" />} onClick={onDelete} /></VStack>
    <Text size="sm" color="secondary">Los cambios se reflejan en el lienzo. Pulsa Guardar para conservar el borrador.</Text>
  </VStack>;
}

function Simulation({ flow, onPath }) {
  const [name, setName] = useState('Lucía');
  const [incoming, setIncoming] = useState('Hola, quiero información');
  const menus = flow.nodes.filter(node => node.data.kind === 'buttons');
  const choices = menus[0]?.data.choices;
  const [answer, setAnswer] = useState(choices ? '' : 'Quiero ver el catálogo');
  const [adId,setAdId]=useState('');
  const [paymentConfirmed,setPaymentConfirmed]=useState(true);
  const [aiOutcome,setAiOutcome] = useState('answered');
  const [result, setResult] = useState(null);
  const run = (selection = answer) => { const next = simulateFlow(flow, { name, incoming, adId, useInbound:true, answer: selection, aiOutcome, paymentConfirmed }); setResult(next); onPath(next.steps,next.stoppedAt); };
  const play = () => { if (choices) { setAnswer(''); run(''); } else run(); };
  return <VStack padding={4} gap={5}>
    <VStack padding={3} gap={2} style={styles.note}><Pill>Prueba local con datos ficticios</Pill><Text size="sm" color="secondary">No usa tu WhatsApp ni envía mensajes. Las esperas se adelantan y las acciones se muestran en este recorrido.</Text></VStack>
    <TextInput label="Nombre del contacto de prueba" value={name} onChange={v => setName(v.slice(0, 80))} />
    <TextInput label="Mensaje que inicia el flujo" value={incoming} onChange={v => setIncoming(v.slice(0, 500))} />
    {entry(flow).ads&&<TextInput label="ID de anuncio de prueba" value={adId} onChange={v=>setAdId(v.slice(0,40))}/>}
    {flow.nodes.some(node => node.data.kind === 'ai') && <HStack gap={2} wrap="wrap">
      <Button label="Simular respuesta de IA" variant={aiOutcome==='answered'?'primary':'secondary'} onClick={()=>setAiOutcome('answered')} />
      <Button label="Simular traspaso a asesor" variant={aiOutcome==='handoff'?'primary':'secondary'} onClick={()=>setAiOutcome('handoff')} />
    </HStack>}
    {flow.nodes.some(node=>node.data.kind==='confirm') && <HStack gap={2} wrap="wrap">
      <Button label="Simular abono confirmado" variant={paymentConfirmed?'primary':'secondary'} onClick={()=>setPaymentConfirmed(true)} />
      <Button label="Simular abono pendiente" variant={!paymentConfirmed?'primary':'secondary'} onClick={()=>setPaymentConfirmed(false)} />
    </HStack>}
    <Button label={result ? 'Reiniciar simulación' : 'Iniciar simulación'} variant="primary" icon={<Icon icon={result ? RotateCcw : Play} size="sm" />} onClick={play} />
    {result?.waiting && <VStack gap={2}>
      <Text weight="semibold">Elige una opción del menú</Text>
      <HStack gap={2} wrap="wrap">{result.waiting.map(choice => <Button key={choice} label={choice} onClick={() => {
        const next = [answer, choice].filter(Boolean).join('\n');
        setAnswer(next);
        run(next);
      }} />)}</HStack>
    </VStack>}
    {result?.errors.length > 0 && <VStack gap={2} role="alert"><Heading level={4}>Revisa el flujo</Heading>{result.errors.map(error => <Text as="p" size="sm" key={error}>{error}</Text>)}</VStack>}
    {result && !result.errors.length && <VStack gap={4} aria-live="polite"><HStack vAlign="center" hAlign="between"><Heading level={4}>{result.waiting ? 'Esperando una opción' : result.paymentPending ? 'Esperando abono' : 'Recorrido completado'}</Heading><Pill icon={Check}>{result.steps.length} pasos</Pill></HStack><VStack gap={5} style={styles.timeline}>{result.steps.map((step, index) => <VStack gap={2} key={step.id}><HStack gap={2} vAlign="center"><Icon icon={ICONS[step.kind]} size="sm" color="accent" /><Text weight="semibold" size="sm">{step.label}</Text><Text size="sm" color="secondary">+{step.minutes} min</Text></HStack><Text as="p" size="sm" style={{ whiteSpace: 'pre-wrap', lineHeight: 1.8 }} color={step.kind === 'message' ? 'primary' : 'secondary'}>{step.detail}</Text></VStack>)}</VStack>{result.tags.length > 0 && <Text size="sm">Etiquetas: {result.tags.join(', ')}</Text>}{result.assigned && <Text size="sm">Responsable: {result.assigned}</Text>}</VStack>}
  </VStack>;
}

const runStates={pending:'En cola',running:'En ejecución',waiting:'Esperando una opción',scheduled:'Seguimiento programado',
  delayed:'Pausa programada',agent_wait:'Esperando más datos',payment_wait:'Esperando confirmar abono',
  done:'Recorrido completado',failed:'Detenido por un error',cancelled:'Cancelado',interrupted:'Interrumpido'};
const messageStates={accepted:'Aceptado por Meta',sent:'Enviado',delivered:'Entregado',read:'Leído',received:'Recibido',
  failed:'Falló',unknown:'Sin confirmación',queued:'En cola'};

function RunHistory({runs,onFocus}) {
  const [expanded,setExpanded]=useState(null);
  if(!runs.length)return <Text>No hay ejecuciones de este flujo.</Text>;
  return runs.map(run=><VStack key={run.id} gap={2} padding={3} style={styles.note}>
    <Text weight="semibold">{runStates[run.state]||run.state} · {run.contact}</Text>
    <Text size="sm" color="secondary">{new Date(run.created).toLocaleString('es-PE')}</Text>
    {run.block&&<Text size="sm">Bloque: {run.block}</Text>}
    {run.reason&&<Text size="sm">{run.reason}</Text>}
    {run.due&&['delayed','scheduled','payment_wait'].includes(run.state)&&<Text size="sm">Próxima acción: {new Date(run.due).toLocaleString('es-PE')}</Text>}
    <HStack gap={2} wrap="wrap">
      {run.steps?.length>0&&<Button size="sm" label={expanded===run.id?'Ocultar recorrido':'Ver recorrido'} onClick={()=>setExpanded(expanded===run.id?null:run.id)}/>}
      {run.step&&<Button size="sm" label="Ubicar bloque" onClick={()=>onFocus(run)}/>}
    </HStack>
    {expanded===run.id&&<VStack gap={3} style={styles.timeline}>{run.steps.map((step,index)=><VStack key={index} gap={1}>
      <Text size="sm" weight="semibold">{step.label}</Text><Text size="sm">{step.detail}</Text>
      {step.status&&<Text size="sm" color="secondary">{messageStates[step.status]||step.status}</Text>}
    </VStack>)}</VStack>}
  </VStack>);
}

function ActivationFields({data,onUpdate}){
  const rules=data.rules||{};
  const patch=values=>onUpdate({rules:{...rules,...values}});
  return <VStack gap={3}>
    <TextArea label="Frases de inicio" description="Hasta 50, separadas por comas. Se ignoran mayúsculas y tildes." value={data.value} rows={3} maxLength={2000} onChange={value=>onUpdate({value})}/>
    <TextArea label="IDs de anuncios" description="Los anuncios tienen prioridad sobre las frases." rows={2} value={rules.ads||''} maxLength={2200} onChange={ads=>patch({ads})}/>
    <TextInput label="Carpeta o producto" value={rules.folder||''} onChange={v=>patch({folder:v.slice(0,60)})}/>
    <HStack gap={2} wrap="wrap">
      <TextInput width="9rem" label="País (PE, PA, EC…)" value={rules.country||''} onChange={v=>patch({country:v.replace(/[^a-z]/gi,'').slice(0,2).toUpperCase()})}/>
      <TextInput width="9rem" label="Prioridad (0 a 99)" inputMode="numeric" value={String(rules.priority??0)} onChange={v=>patch({priority:v.replace(/\D/g,'').slice(0,2)})}/>
    </HStack>
    <Text size="sm" color="secondary">Gana la prioridad más alta. En caso de empate se prefiere la frase más larga.</Text>
    <HStack gap={2} wrap="wrap">
      <Button size="sm" variant={rules.repeat===false?'secondary':'primary'} label={rules.repeat===false?'Una vez por contacto':'Repetible'} onClick={()=>patch({repeat:rules.repeat===false})}/>
      <Button size="sm" variant={rules.fallback?'primary':'secondary'} label={rules.fallback?'Bienvenida activa':'Usar como bienvenida'} onClick={()=>patch({fallback:!rules.fallback})}/>
    </HStack>
    <Text size="sm" color="secondary">La bienvenida atiende mensajes que no coinciden con otro flujo.</Text>
    <Text weight="semibold">Prueba A/B</Text>
    <TextInput label="Grupo de variantes (opcional)" value={rules.experiment||''} onChange={v=>patch({experiment:v.slice(0,50)})} description="Usa el mismo grupo, líneas y activadores en cada variante. El reparto solo afecta a nuevos clientes."/>
    {rules.experiment&&<TextInput label="Peso de esta variante (1 a 100)" description="Pesos 1 y 1 reparten a partes iguales. Pesos 3 y 1 reparten 75 % y 25 %." value={String(rules.weight??1)} onChange={v=>patch({weight:v.replace(/\D/g,'').slice(0,3)})}/>}
    <Text weight="semibold">Horarios de seguimiento</Text>
    <HStack gap={2} wrap="wrap">{[['from','Desde'],['to','Hasta']].map(([k,l])=><TextInput key={k} width="9rem" label={l} placeholder={k==='from'?'07:00':'22:00'} value={rules[k]||''} onChange={v=>patch({[k]:v.slice(0,5)})}/>)}</HStack>
    <Text color="secondary" size="sm">Hora de Lima, Quito y Panamá. Deja ambos campos vacíos para no limitar el horario. Se respeta la ventana de WhatsApp.</Text>
  </VStack>;
}
function Materials({info,node,onUpdate}){
  const [options,setOptions]=useState([]);
  const [error,setError]=useState('');
  const [sending,setSending]=useState(false);
  const target=useRef(null);
  const ids=node.data.files||[];
  useEffect(()=>{let mounted=true;info.request('/flow-files').then(d=>{if(mounted)setOptions(d.files);}).catch(e=>setError(e.message));return()=>{mounted=false;};},[info]);
  async function upload(event){
    const files=[...event.target.files];event.target.value='';
    setSending(true);setError('');
    try{
      for(const file of files){
        const body=new FormData();body.append('file',file);
        const {file:saved}=await info.request('/flow-files','POST',body);
        setOptions(prev=>[saved,...prev]);
      }
      setError('Archivos subidos. Elígelos en la lista para adjuntarlos.');
    }catch(e){setError(e.message);}finally{setSending(false);}
  }
  return <VStack gap={2}>
    <Text weight="semibold">Material adjunto</Text>
    <input ref={target} type="file" hidden multiple accept=".jpg,.jpeg,.png,.pdf,.ogg" onChange={upload}/>
    <Button size="sm" isDisabled={sending} label={sending?'Subiendo…':'Subir PDF, imagen o audio OGG'} onClick={()=>target.current?.click()}/>
    {!!options.length&&<MultiSelector label="Se enviarán después del texto" value={ids} hasSearch options={options.map(f=>({value:f.id,label:f.filename}))} onChange={files=>onUpdate({files:files.slice(0,40)})} placeholder="Elegir archivos" presentation="adaptive" triggerDisplay="labels"/>}
    {ids.map((id,i)=><Text key={id} size="sm">{i+1}. {options.find(f=>f.id===id)?.filename||'Revisar archivo'}</Text>)}
    <Text size="sm" color="secondary">{error||'Hasta 40 archivos por bloque. Se envían en el orden de selección.'}</Text>
  </VStack>;
}
function FlowChecks({info}){
  const [phoneId,line]=useState(info.numbers[0]?.phoneId);
  const [body,msg]=useState(''),[adId,ad]=useState(''),[customer,setCustomer]=useState(''),[result,setResult]=useState('');
  async function check(){
    try{
      const r=await info.request('/flow-preview','POST',{phoneId,body,adId,customer});
      setResult([r.name,r.reason,r.ready?'':'La línea no está lista para automatizar.'].filter(Boolean).join(' · '));
    }catch(e){setResult(e.message);}
  }
  return <VStack gap={3}>
    <Text size="sm" color="secondary">Simula una entrada nueva sobre las versiones activas, sin enviar mensajes ni hacer asignaciones.</Text>
    <Selector label="Número de entrada" value={phoneId} onChange={line} options={info.numbers.map(n=>({value:n.phoneId,label:numberLabel(n)}))}/>
    <TextInput label="Mensaje" value={body} onChange={msg}/>
    <TextInput label="ID de anuncio (opcional)" value={adId} onChange={ad}/>
    <TextInput label="Identificador de prueba para A/B" value={customer} onChange={setCustomer}/>
    <Button label="Ver qué flujo respondería" variant="primary" isDisabled={!phoneId||(!body.trim()&&!adId.trim())} onClick={check}/>
    <Text role="status">{result}</Text>
  </VStack>;
}
function FlowActions({info,doc,onEdit,onCopy}){
  const [revisions,setRevisions]=useState([]),[error,setError]=useState('');
  const [summary,compare]=useState([]);
  async function diff(){
    try{
      const old=await info.request(path+'?revision='+doc.publishedRevision);
      const changes=[];
      if(old.graph.name!==doc.graph.name)changes.push('Nombre del flujo');
      if(old.phoneIds.join()!==doc.phoneIds.join())changes.push('Números de WhatsApp');
      if(JSON.stringify(old.graph.edges)!==JSON.stringify(doc.graph.edges))changes.push('Conexiones entre bloques');
      for(const node of doc.graph.nodes){
        const original=old.graph.nodes.find(item=>item.id===node.id);
        if(!original||JSON.stringify(original.data)!==JSON.stringify(node.data))changes.push((original?'Modificado · ':'Nuevo · ')+node.data.label);
      }
      for(const node of old.graph.nodes)if(!doc.graph.nodes.some(item=>item.id===node.id))changes.push('Retirado · '+node.data.label);
      compare(changes.length?changes:['Sin cambios de contenido o conexiones.']);
    }catch(e){setError(e.message);}
  }
  const path='/flows/'+doc.id+'/versions';
  async function history(version){
    try{
      if(!version){setRevisions((await info.request(path)).versions);return;}
      const previous=await info.request(path+'?revision='+version);
      onEdit({...doc,...previous},'restore');
    }catch(e){setError(e.message);}
  }
  function download(){
    const href=URL.createObjectURL(new Blob([JSON.stringify(doc.graph,null,2)],{type:'application/json'}));
    const a=document.createElement('a');a.href=href;a.download='lazo-flujo-v'+doc.revision+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(href),2000);
  }
  return <VStack gap={3}>
    <Button label="Configurar números y activadores" variant="primary" onClick={()=>onEdit(doc,'rules')}/>
    <Button label="Duplicar como borrador" onClick={()=>onCopy(doc.graph)}/>
    <Button label="Exportar borrador JSON" onClick={download}/>
    <Text size="sm" color="secondary">Incluye textos, instrucciones y enlaces privados. Los archivos se referencian por ID. Conserva la copia en un lugar seguro.</Text>
    {doc.publishedRevision&&doc.publishedRevision!==doc.revision?<Button label={'Comparar v'+doc.publishedRevision+' con v'+doc.revision} onClick={diff}/>:null}
    {summary.map((item,i)=><Text size="sm" key={i}>{item}</Text>)}
    <Button label="Historial de versiones" onClick={()=>history()}/>
    {revisions.length>0&&<Text size="sm">Recupera una versión como borrador. La versión activa sigue funcionando hasta que publiques los cambios.</Text>}
    {revisions.map(v=><Button key={v.revision} label={'Recuperar v'+v.revision+' · '+new Date(v.created).toLocaleString('es-PE')} variant="ghost" onClick={()=>history(v.revision)}/>)}
    {error&&<Text>{error}</Text>}
  </VStack>;
}
const numberLabel=n=>[n.alias,n.number||'ID Meta …'+n.phoneId.slice(-6)].filter(Boolean).join(' · ');
function FlowLibrary({info,flows,loading,busy,onWorkspace,onOpen,onNew,onDemo,status,mode,changeMode,onCopy}){
  const [query,setQuery]=useState(''),[line,setLine]=useState(''),[folder,setFolder]=useState(''),[country,setCountry]=useState(''),[state,setState]=useState('');
  const [action,setAction]=useState(null),[selection,select]=useState(null),[error,setError]=useState('');
  const [metrics,setMetrics]=useState([]),upload=useRef(null);
  useEffect(()=>{let live=true;if(info)info.request('/flow-metrics').then(r=>{if(live)setMetrics(r.metrics);}).catch(e=>{if(live)setError(e.message);});return()=>{live=false;};},[info]);
  const rows=flows.map(doc=>({doc,rule:entry(doc.graph),state:doc.active?'Activo':doc.publishedRevision?'Pausado':'Borrador'}));
  const filters=(key,title)=>[{value:'',label:title},...[...new Set(rows.map(x=>x.rule[key]).filter(Boolean))].sort().map(value=>({value,label:value}))];
  const visible=rows.filter(({doc,rule,state:status})=>
    (!folder||rule.folder===folder)&&(!country||rule.country===country)&&(!state||state===status)&&
    (!line||doc.phoneIds.includes(line)||doc.activePhoneIds.includes(line))&&
    folded([doc.graph.name,rule.folder,rule.country,...rule.terms,...rule.adIds,rule.experiment,...(doc.live?.terms||[]),...(doc.live?.adIds||[])].join(' ')).includes(folded(query)));
  async function importFile(event){
    const file=event.target.files[0];event.target.value='';
    if(!file)return;
    try{if(file.size>5000000)throw Error('Archivo demasiado grande.');onCopy(parseDraft(await file.text()),true);}
    catch(e){setError('No se pudo importar. '+e.message);}
  }
  return <Layout height="fill" header={<LayoutHeader hasDivider padding={3}>
    <HStack gap={3} hAlign="between" vAlign="center" wrap="wrap">
      <HStack gap={2} vAlign="center"><img src="./marca.svg" alt="LAZO" style={styles.brand}/><Heading level={2}>Flujos</Heading></HStack>
      <HStack gap={2} vAlign="center"><IconButton label={mode==='dark'?'Cambiar a modo claro':'Cambiar a modo oscuro'} variant="ghost" icon={<Icon icon={mode==='dark'?Sun:Moon} size="sm"/>} onClick={changeMode}/>
        <Button label="Volver al CRM" variant="ghost" href="/app/" /></HStack>
    </HStack>
  </LayoutHeader>}>
    <LayoutContent padding={4}><VStack gap={4} width="100%" style={{maxWidth:'86rem',marginInline:'auto'}}>
      {info&&<>
        <HStack gap={2} wrap="wrap" hAlign="between" vAlign="center">
          <Selector label="Espacio de trabajo" value={info.identity.company.id} width="min(100%, 20rem)" isDisabled={busy} hasSearch={info.workspaces.length>8} presentation="adaptive"
            options={info.workspaces.map(space=>({value:space.id,label:space.name}))} onChange={onWorkspace} />
          <HStack gap={2} wrap="wrap">
            <input type="file" ref={upload} hidden accept=".json" onChange={importFile}/>
            <Button label="Importar" variant="ghost" size="sm" isDisabled={busy} onClick={()=>upload.current?.click()}/>
            <Button label="Probar entrada" size="sm" icon={<Icon icon={Play} size="sm"/>} onClick={()=>setAction('preview')} isDisabled={busy||!info.numbers.length}/>
            <Button label="Nuevo flujo" icon={<Icon icon={Plus} size="sm"/>} variant="primary" isDisabled={busy} onClick={onNew}/>
          </HStack>
        </HStack>
        {!info.numbers.length&&<Text color="secondary" size="sm">Vincula WhatsApp desde Conexiones del CRM.</Text>}
        <HStack gap={2} wrap="wrap" vAlign="end">
          <TextInput label="Buscar" placeholder="Nombre, frase o anuncio" type="search" size="sm" value={query} onChange={setQuery} hasClear/>
          <Selector label="Carpeta" size="sm" value={folder} onChange={setFolder} options={filters('folder','Todas las carpetas')} presentation="adaptive"/>
          <Selector label="País" size="sm" value={country} onChange={setCountry} options={filters('country','Todos los países')} presentation="adaptive"/>
          <Selector label="Filtrar por número" size="sm" value={line} onChange={setLine} presentation="adaptive"
            options={[{value:'',label:'Todos los números'},...info.numbers.map(n=>({value:n.phoneId,label:numberLabel(n)}))]} />
        </HStack>
        <HStack gap={1} wrap="wrap">{['','Activo','Pausado','Borrador'].map(v=><Button key={v} size="sm" variant={state===v?'primary':'ghost'} label={(v||'Todos')+' · '+rows.filter(r=>!v||r.state===v).length} onClick={()=>setState(v)}/>)}</HStack>
        <VStack gap={2} aria-label="Flujos guardados">
          {visible.map(({doc,rule,state:status})=>{
            const active=doc.live||rule, ids=doc.active?doc.activePhoneIds:doc.phoneIds;
            const numbers=info.numbers.filter(n=>ids.includes(n.phoneId));
            const changes=doc.active&&doc.revision!==doc.publishedRevision;
            const stats=metrics.filter(m=>m.flow_id===doc.id&&m.phone_id===(line||''));
            const notes=[rule.folder,rule.country,rule.experiment&&'A/B · '+rule.experiment].filter(Boolean);
            return <VStack gap={2} paddingInline={4} paddingBlock={3} key={doc.id} style={styles.note}>
              <HStack gap={3} wrap="wrap" vAlign="center" hAlign="between">
                <VStack gap={1} style={{flex:'1 1 12rem',minWidth:0,overflowWrap:'anywhere'}}>
                  <Text weight="semibold">{doc.graph.name}</Text>
                  <Text size="sm" color="secondary">{notes.join(' · ')||'Sin carpeta'} · {doc.graph.nodes.length} bloques</Text>
                </VStack>
                <VStack gap={1} style={{flex:'1 1 13rem',minWidth:0,overflowWrap:'anywhere'}}>
                  <Text size="sm" weight="semibold">{numbers.length?numberLabel(numbers[0])+(numbers.length>1?' + '+(numbers.length-1):''):'Sin línea asignada'}</Text>
                  <Text size="sm" color="secondary">{active.terms.length} frases · {active.adIds.length} anuncios{active.fallback?' · Bienvenida':''}</Text>
                </VStack>
                <VStack gap={1}>{doc.active?<Pill>{'Activo · v'+doc.publishedRevision}</Pill>:<Text color="secondary" size="sm" weight="semibold">{status}</Text>}
                  {!ids.length&&<Text size="sm">Falta asignar línea</Text>}
                  {doc.active&&numbers.some(n=>n.mode==='paused')&&<Text size="sm">Hay líneas en pausa</Text>}
                  {doc.active&&numbers.length>0&&numbers.every(n=>n.testOnly&&n.mode!=='paused')&&<Text size="sm">Solo pruebas</Text>}
                  {changes&&<Text size="sm">Borrador v{doc.revision} sin publicar</Text>}</VStack>
                <HStack gap={1} wrap="wrap">
                  <Button label="Configurar" size="sm" variant="ghost" isDisabled={busy} onClick={()=>onOpen(doc,'rules')}/>
                  <Button label="Editar" size="sm" isDisabled={busy} onClick={()=>onOpen(doc)}/>
                  <IconButton label={'Más opciones de '+doc.graph.name} variant="ghost" icon={<Icon icon={Ellipsis} size="sm"/>} onClick={()=>{select(doc);setAction('doc');}}/>
                </HStack>
              </HStack>
              {stats.map(m=><Text key={m.phone_id} size="sm" color="secondary">{m.phone_id?(info.numbers.find(n=>n.phoneId===m.phone_id)?.alias||'Línea …'+m.phone_id.slice(-4)):'Todas las líneas'} · {m.buyers}/{m.customers} clientes con pago ({(100*m.buyers/Math.max(m.customers,1)).toFixed(1)} %) · {m.finished}/{m.runs} recorridos completos · {m.failed} incidencias</Text>)}
            </VStack>;
          })}
          {!visible.length&&<Text color="secondary">{flows.length?'No hay flujos con esos filtros.':'Crea tu primer flujo con una plantilla de venta o bienvenida.'}</Text>}
        </VStack>
      </>}
      {!info&&!loading&&<Button label="Abrir simulador" onClick={onDemo} />}
      <Text size="sm" color="secondary" role="status">{loading?'Cargando tus flujos…':error||status}</Text>
    </VStack></LayoutContent>
    {info&&<Drawer label="Herramientas de flujos" isOpen={!!action} onOpenChange={open=>!open&&setAction(null)} width="25rem">
      <Layout height="fill" header={<LayoutHeader padding={3}><DrawerHeader title={action==='preview'?'Probar entrada':selection?.graph.name||'Opciones'} onOpenChange={()=>setAction(null)}/></LayoutHeader>}>
        <LayoutContent padding={3}>{action==='preview'?<FlowChecks info={info}/>:selection&&<FlowActions doc={selection} info={info} onCopy={onCopy} onEdit={onOpen}/>}</LayoutContent>
      </Layout>
    </Drawer>}
  </Layout>;
}

function Editor() {
  const initial = useRef(null); if (!initial.current) initial.current = loadInitial();
  const [nodes, setNodes, applyNodes] = useNodesState(initial.current.flow.nodes);
  const [edges, setEdges, applyEdges] = useEdgesState(initial.current.flow.edges);
  const [name, setName] = useState(initial.current.flow.name);
  const [selectedId, setSelectedId] = useState('bienvenida');
  const [dirty, setDirty] = useState(false);
  const [status, setStatus] = useState(initial.current.issue || (initial.current.restored ? 'Borrador recuperado de este navegador.' : 'Ejemplo listo para explorar.'));
  const [mode, setMode] = useState(readWorkspaceTheme);
  const [library,setLibrary]=useState(true);
  const [phoneIds,setPhoneIds]=useState([]);
  const [panel, setPanel] = useState('');
  const [snapshot, setSnapshot] = useState(null);
  const [path, setPath] = useState([]);
  const [stoppedAt,setStoppedAt]=useState(null);
  const [isRestoreConfirm, setRestoreConfirm] = useState(false);
  const [serverInfo, setServerInfo] = useState(null);
  const [serverDoc, setServerDoc] = useState(null);
  const [serverLoading, setServerLoading] = useState(true);
  const [serverBusy, setServerBusy] = useState(false);
  const [savedFlows, setSavedFlows] = useState([]);
  const [runHistory, setRunHistory] = useState([]);
  const editEpoch = useRef(0);
  const mobile = useMedia('(max-width: 719px)');
  const prefersReduced = useMedia('(prefers-reduced-motion: reduce)');
  const [still, setStill] = useState(false);
  const motion = !(still || prefersReduced);
  const api = useReactFlow();
  const viewportKey=serverDoc?.id?'lazo:view:'+serverDoc.id+':'+(mobile?'mobile':'desktop'):null;
  const remembered=useMemo(()=>{
    try{
      if(!viewportKey)return;
      const pos=JSON.parse(localStorage.getItem(viewportKey)||'null');
      if(pos&&Number.isFinite(pos.x)&&Number.isFinite(pos.y)&&pos.zoom>=.12&&pos.zoom<=1.6)return pos;
    }catch{}
  },[viewportKey]);
  const flow = useMemo(() => ({ version: 1, name, nodes, edges }), [name, nodes, edges]);
  const issues = useMemo(() => validateFlow(flow), [flow]);
  const selected = nodes.find(node => node.id === selectedId);
  const mutate = () => { editEpoch.current++; setDirty(true); setPath([]); };
  const onNodesChange = useCallback(changes => { const events = changes.toArray(); applyNodes(changes); setSelectedId(previous => { const picked = events.find(change => change.type === 'select' && change.selected); return picked ? picked.id : events.some(change => change.type === 'select' && !change.selected && change.id === previous) ? null : previous; }); if (events.some(change => ['position', 'remove', 'add'].includes(change.type))) { editEpoch.current++; setDirty(true); setPath([]); } }, [applyNodes]);
  const onEdgesChange = useCallback(changes => { const events = changes.toArray(); applyEdges(changes); if (events.some(change => change.type !== 'select')) { editEpoch.current++; setDirty(true); setPath([]); } }, [applyEdges]);
  function showDocument(doc) { const next=parseDraft(JSON.stringify(doc.graph));setNodes(next.nodes);setEdges(next.edges);setName(next.name);setServerDoc(doc);setPhoneIds(doc.phoneIds??(serverInfo?.numbers.length===1?[serverInfo.numbers[0].phoneId]:[]));setDirty(false);setPath([]);setSelectedId(next.nodes[1]?.id||null);editEpoch.current++; }
  useEffect(() => {
    let cancelled=false;
    connectFlowsServer().then(info=>{
      if(cancelled)return;setServerInfo(info);setSavedFlows(info.flows);
      setStatus('');
    }).catch(error=>{if(!cancelled)setStatus(error.message);}).finally(()=>{if(!cancelled)setServerLoading(false);});
    return ()=>{cancelled=true;};
  }, []);
  useEffect(()=>{
    const sync=event=>{if(event.type==='pageshow'||event.key===themeKey)setMode(readWorkspaceTheme());};
    window.addEventListener('storage',sync);
    window.addEventListener('pageshow',sync);
    return ()=>{window.removeEventListener('storage',sync);window.removeEventListener('pageshow',sync);};
  },[]);
  async function switchWorkspace(companyId) {
    if(!serverInfo||serverBusy||dirty||!companyId||companyId===serverInfo.identity.company.id)return;
    setServerBusy(true);
    try{
      await serverInfo.request('/companies/switch','POST',{companyId});
      setServerInfo(null);setSavedFlows([]);setServerDoc(null);setPhoneIds([]);
      const info=await connectFlowsServer();
      setServerInfo(info);setSavedFlows(info.flows);setStatus('');
    }catch(error){serverFailure(error);}
    finally{setServerBusy(false);}
  }
  function serverFailure(error) {setStatus(error.message);if(error.contextChanged){setServerInfo(null);setServerDoc(null);setSavedFlows([]);setRunHistory([]);const next=exampleFlow();setNodes(next.nodes);setEdges(next.edges);setName(next.name);setDirty(false);setStatus('La sesión o empresa cambió. Recarga esta página para confirmar tu acceso.');}}
  async function saveServer() {
    if(serverBusy)return;
    if(!serverInfo)return saveLocal();
    setServerBusy(true);const epoch=editEpoch.current;
    try {const graph=parseDraft(JSON.stringify(flow));const result=await serverInfo.request(serverDoc?'/flows/'+serverDoc.id:'/flows',serverDoc?'PUT':'POST',{graph,phoneIds,revision:serverDoc?.revision});setServerDoc(result);setSavedFlows(current=>[result,...current.filter(item=>item.id!==result.id)]);setDirty(editEpoch.current!==epoch);setStatus(`Borrador guardado en ${serverInfo.identity.company.name}. ${result.active?'La versión activa sigue funcionando.':'Todavía no está activo.'}`);}catch(error){serverFailure(error);}finally{setServerBusy(false);}
  }
  async function activation(action) {
    if(!serverInfo||!serverDoc||serverBusy)return;
    if(action==='activate'&&dirty)return setStatus('Guarda los cambios antes de activar la nueva versión.');
    if(action==='activate'&&nodes.some(n=>n.data.kind==='plan')){
      const plans=nodes.filter(n=>n.data.kind==='plan').map(n=>n.data.value+' · '+n.data.sale.currency+' '+n.data.sale.price);
      const lines=serverInfo.numbers.filter(n=>phoneIds.includes(n.phoneId)).map(numberLabel);
      if(!window.confirm(['Revisa el país, las líneas, la cuenta de cobro y los enlaces antes de activar.',...lines,...plans,'¿Confirmas estos datos?'].join('\n')))return;
    }
    if(action==='pause'&&!window.confirm('Pausar cancelará recorridos abiertos y seguimientos de este flujo. ¿Continuar?'))return;
    setServerBusy(true);
    try{const result=await serverInfo.request('/flows/'+serverDoc.id+'/'+action,'POST',{revision:serverDoc.revision});setServerDoc(result);setSavedFlows(current=>[result,...current.filter(item=>item.id!==result.id)]);setStatus(action==='pause'?'Flujo pausado. No iniciará nuevas ejecuciones.':'Flujo activo para los nuevos mensajes de los números seleccionados.');}catch(error){serverFailure(error);}finally{setServerBusy(false);}
  }
  async function openSaved() {
    if(dirty){setStatus('Guarda los cambios actuales antes de volver a tus flujos.');return;}
    setLibrary(true);setPanel('');
    if(!serverInfo||serverBusy)return;
    setServerBusy(true);
    try{const result=await serverInfo.request('/flows');setSavedFlows(result.flows);setStatus('');}
    catch(error){serverFailure(error);}
    finally{setServerBusy(false);}
  }
  async function openHistory() {if(!serverInfo||!serverDoc||serverBusy)return;setServerBusy(true);try{const result=await serverInfo.request('/flows/'+serverDoc.id+'/runs');setRunHistory(result.runs);setPanel('history');}catch(error){serverFailure(error);}finally{setServerBusy(false);}}
  function newServerFlow(graph=chainedWelcomeFlow()) {if(dirty||serverBusy)return setStatus('Guarda el borrador actual antes de crear otro.');showDocument({graph});setServerDoc(null);setDirty(true);setPanel('');setLibrary(false);setStatus('Plantilla preparada. Completa los datos y guarda el borrador.');}
  useEffect(() => { const warn = event => { if (dirty) { event.preventDefault(); event.returnValue = ''; } }; window.addEventListener('beforeunload', warn); return () => window.removeEventListener('beforeunload', warn); }, [dirty]);
  const update = patch => { setNodes(current => current.map(node => node.id === selectedId ? { ...node, data: { ...node.data, ...patch } } : node)); mutate(); };
  const [insertion,setInsertion]=useState(null);
  const openInsert=useCallback(id=>{setInsertion(id);setPanel('insert');},[]);
  const add = kind => {
    if (nodes.length >= 80) return setStatus('El laboratorio admite hasta 80 bloques.');
    if (kind === 'trigger' && nodes.some(node => node.data.kind === 'trigger')) return setStatus('Ya hay un Inicio. Selecciónalo para cambiar su palabra clave.');
    const position = api.screenToFlowPosition({ x: window.innerWidth * .50, y: window.innerHeight * .46 });
    const node = createNode(kind, crypto.randomUUID(), position);
    if(panel==='insert') {
      const edge=edges.find(item=>item.id===insertion);
      if(!edge||!canInsert(kind))return setStatus('Elige un bloque con una entrada y una salida.');
      const source=nodes.find(item=>item.id===edge.source),target=nodes.find(item=>item.id===edge.target);
      if(!source||!target)return;
      node.position={x:(source.position.x+target.position.x)/2,y:(source.position.y+target.position.y)/2+160};
      const next=[...nodes,node];
      const first=connectNodes({source:source.id,target:node.id,sourceHandle:edge.sourceHandle},next,edges.filter(item=>item.id!==edge.id));
      setEdges(connectNodes({source:node.id,target:target.id},next,first));
      setInsertion(null);
    }
    setNodes(current => [...current.map(item => ({ ...item, selected: false })), { ...node, selected: true }]);
    setSelectedId(node.id); mutate(); setPanel('inspector'); setStatus(panel==='insert'?'Bloque insertado y conectado.':`${BLOCKS[kind].name} añadido. Conecta sus puntos para incluirlo en el recorrido.`);
  };
  const duplicate = () => { if (!selected || nodes.length >= 80) return; if (selected.data.kind === 'trigger') return setStatus('El flujo admite un solo Inicio.'); const node = { ...selected, id: crypto.randomUUID(), position: { x: selected.position.x + 35, y: selected.position.y + 150 }, data: { ...selected.data, label: `${selected.data.label.slice(0, 80)} (copia)` }, selected: true }; setNodes(current => [...current.map(item => ({ ...item, selected: false })), node]); setSelectedId(node.id); mutate(); setStatus('Bloque duplicado. Conéctalo para usarlo.'); };
  const remove = () => { if (!selected) return; setNodes(current => current.filter(node => node.id !== selectedId)); setEdges(current => current.filter(edge => edge.source !== selectedId && edge.target !== selectedId)); setSelectedId(null); mutate(); setStatus('Bloque eliminado del borrador.'); };
  const saveLocal = () => { try { const clean = parseDraft(JSON.stringify(flow)); localStorage.setItem(DRAFT_KEY, JSON.stringify(clean)); setDirty(false); setStatus(issues.length ? 'Borrador guardado en este navegador. Completa las conexiones antes de simular.' : 'Borrador guardado en este navegador.'); } catch { setStatus('No se pudo guardar. Comprueba el espacio o los permisos de almacenamiento del navegador.'); } };
  const restore = () => { const next = exampleFlow(); setNodes(next.nodes); setEdges(next.edges); setName(next.name); setSelectedId('bienvenida'); setRestoreConfirm(false); mutate(); setStatus('Ejemplo restaurado. Guarda para reemplazar el borrador anterior.'); requestAnimationFrame(() => api.fitView({ padding: '12%', duration: motion ? 250 : 0 })); };
  const onConnect = connection => { try { const next = connectNodes(connection, nodes, edges); setEdges(next); mutate(); setStatus('Conexión creada. Cada salida tiene un único destino.'); } catch (error) { setStatus(error.message); } };
  const showSimulation = () => { try { setSnapshot(parseDraft(JSON.stringify(flow))); setPath([]); setStoppedAt(null); setPanel('simulation'); } catch { setStatus('No se puede simular este borrador. Reduce su tamaño o mueve los bloques más cerca del inicio.'); } };
  const changeMode = () => { const next = mode === 'dark' ? 'light' : 'dark'; saveWorkspaceTheme(next);setMode(next); };
  const renderedNodes = useMemo(() => nodes.map(node => ({ ...node, selected: node.id === selectedId, data: { ...node.data, assigneeLabel:serverInfo?.members.find(member=>member.id===node.data.value)?.name, running: path.some(step => step.id === node.id),stopped:node.id===stoppedAt } })), [nodes, selectedId, path,stoppedAt,serverInfo]);
  const renderedEdges = useMemo(() => { const visited = new Set(traversedEdgeIds(path, edges)); return edges.map(edge => ({ ...edge, type:'insertable', data:{insert:openInsert}, animated: motion&&visited.has(edge.id), markerEnd: { type: MarkerType.ArrowClosed }, style: { stroke: visited.has(edge.id) ? 'var(--lazo-mint)' : 'var(--color-border-emphasized)',strokeWidth:visited.has(edge.id)?3:2 } })); }, [edges, motion, path,openInsert]);
  const palette = <Palette onAdd={add} count={nodes.length} />;
  const inspector = <Inspector info={serverInfo} node={selected} onUpdate={update} onDuplicate={duplicate} onDelete={remove} members={serverInfo?.members} offers={serverInfo?.offers} thirdButtonConnected={edges.some(edge => edge.source === selectedId && edge.sourceHandle === 'option-3')} />;
  const selectNode = (_, node) => setSelectedId(node.id);
  const editNode = (_, node) => { setSelectedId(node.id); setPanel('inspector'); };
  const markSimulation=(steps,stopped)=>{
    setPath(steps);
    setStoppedAt(stopped||null);
    if(stopped)api.fitView({nodes:[{id:stopped}],maxZoom:1,padding:.35,duration:motion?280:0});
  };
  function locateRun(run) {
    if(!nodes.some(node=>node.id===run.step)||serverDoc?.revision!==run.revision||dirty){
      setPanel('');
      setStatus('La ejecución pertenece a otra versión del flujo. El recorrido queda visible en Historial.');
      return;
    }
    setSelectedId(run.step);
    setStoppedAt(run.state==='failed'?run.step:null);
    setPanel('');
    api.fitView({nodes:[{id:run.step}],maxZoom:1,padding:.35,duration:motion?280:0});
  }

  const templates=<Drawer isOpen={panel==='templates'} onOpenChange={open=>!open&&setPanel('')} label="Elegir plantilla" width="24rem">
    <VStack gap={3}><DrawerHeader title="Nuevo flujo" subtitle={serverInfo?.identity.company.name} onOpenChange={()=>setPanel('')} />
      <Button label="Bienvenida con botones" onClick={()=>newServerFlow()} />
      <Button label="Venta con pago anticipado" onClick={()=>newServerFlow(digitalSaleFlow())} />
      <Button label="Entrega con aporte voluntario" onClick={()=>newServerFlow(digitalSaleFlow('gift'))} />
      <Button label="Venta contra entrega digital"  onClick={()=>newServerFlow(digitalSaleFlow('postpaid'))} />
    </VStack>
  </Drawer>;
  if(library)return <Theme theme={lazoTheme} mode={mode}><VStack style={styles.app} gap={0}>
    <FlowLibrary key={serverInfo?.identity.company.id} info={serverInfo} flows={savedFlows} loading={serverLoading} busy={serverBusy}
      onWorkspace={switchWorkspace} onNew={()=>setPanel('templates')} onDemo={()=>setLibrary(false)}
      onCopy={(graph,imported=false)=>{
        const copy=parseDraft(JSON.stringify(graph));copy.name=('Copia · '+copy.name).slice(0,100);
        if(imported)for(const n of copy.nodes){delete n.data.files;if(['assign','handoff'].includes(n.data.kind))n.data.value='';}
        newServerFlow(copy);setPhoneIds([]);setStatus('Copia sin líneas. Revisa materiales, cuentas de cobro, precios y asesores antes de activar.');
      }}
      onOpen={(doc,action)=>{
        showDocument(doc);setLibrary(false);setStatus('');
        if(action==='rules'){setSelectedId(doc.graph.nodes.find(n=>n.data.kind==='trigger')?.id);setPanel('rules');}
        if(action==='restore'){setDirty(true);setStatus('Versión recuperada. Guarda para conservarla como un nuevo borrador.');}
      }} status={status} mode={mode} changeMode={changeMode}/>
    {templates}
  </VStack></Theme>;
  return <Theme theme={lazoTheme} mode={mode}><VStack style={styles.app} gap={0}>
      <Layout height="fill" padding={0} header={<LayoutHeader hasDivider padding={0}>
        <VStack paddingInline={3} paddingBlock={2} gap={2}>
          <HStack gap={2} wrap="wrap" hAlign="between" vAlign="center">
            <HStack gap={2} vAlign="center" style={{minWidth:0}}>
              <img src="./marca.svg" alt="LAZO" style={styles.brand} />
              <TextInput label="Nombre del flujo" isLabelHidden value={name} onChange={next=>{setName(next.slice(0,100));mutate();}} width={mobile?'11rem':'17rem'} size="sm" />
              {!mobile&&<Pill>{serverDoc?.active?'Activo':serverInfo?'Borrador':'Simulación local'}</Pill>}
            </HStack>
            <HStack gap={2} wrap="wrap" vAlign="center">
              <Button label="Agregar bloque" size="sm" variant="primary" icon={<Icon icon={Plus} size="sm" />} onClick={()=>setPanel('palette')} />
              <IconButton label="Editar bloque seleccionado" isDisabled={!selected} icon={<Icon icon={Settings2} size="sm" />} onClick={()=>setPanel('inspector')} />
              <Button label="Guardar" size="sm" isDisabled={serverBusy||serverLoading} icon={<Icon icon={Save} size="sm" />} onClick={saveServer} />
              <Button label="Probar" size="sm" icon={<Icon icon={Play} size="sm" />} onClick={showSimulation} />
              <IconButton label={mode==='dark'?'Cambiar a modo claro':'Cambiar a modo oscuro'} variant="ghost" icon={<Icon icon={mode==='dark'?Sun:Moon} size="sm" />} onClick={changeMode} />
              <Button label="Mis flujos" variant="ghost" size="sm" onClick={openSaved} isDisabled={serverBusy} />
            </HStack>
          </HStack>
          {serverInfo&&<HStack gap={2} wrap="wrap" vAlign="center">
            <Button label="Activadores y líneas" size="sm" variant="secondary" onClick={()=>setPanel('rules')}/>
            <Button label="Nuevo flujo" size="sm" onClick={()=>setPanel('templates')} isDisabled={serverBusy||dirty} />
            <Button label="Activar versión guardada" size="sm" onClick={()=>activation('activate')} isDisabled={serverBusy||!serverDoc||dirty||!serverDoc.phoneIds.length||serverDoc.phoneIds.some(id=>!serverInfo.numbers.find(n=>n.phoneId===id)?.canActivate)||(serverDoc.active&&serverDoc.publishedRevision===serverDoc.revision)} />
            {serverDoc?.active&&<Button label="Pausar flujo" size="sm" onClick={()=>activation('pause')} isDisabled={serverBusy} />}
            <Button label="Historial de ejecuciones" size="sm" onClick={openHistory} isDisabled={serverBusy||!serverDoc} />
            <MultiSelector label="Números de WhatsApp del flujo" isLabelHidden size="sm" width="min(100%, 15rem)" presentation="adaptive"
              value={phoneIds} onChange={ids=>{setPhoneIds(ids);mutate();}} isDisabled={serverBusy||!serverInfo.numbers.length}
              hasSearch={serverInfo.numbers.length>8} placeholder="Asignar números" triggerDisplay="labels"
              options={serverInfo.numbers.map(n=>({value:n.phoneId,label:numberLabel(n)}))} />
            <Text size="sm" color="secondary">{!phoneIds.length?'Asigna al menos una línea':phoneIds.some(id=>!serverInfo.numbers.find(n=>n.phoneId===id)?.canActivate)?'Revisa el modo y la verificación en Conexiones':serverInfo.identity.company.name}</Text>
          </HStack>}
        </VStack>
      </LayoutHeader>} footer={<LayoutFooter hasDivider padding={2}>
        <HStack hAlign="between" gap={2} wrap="wrap">
          <Text size="sm" role="status" aria-live="polite">{status}</Text>
          <Text size="sm" color="secondary">{issues.length?`${issues.length} ajustes pendientes · `:''}{dirty?'Cambios sin guardar · ':''}{nodes.length} bloques · {edges.length} conexiones</Text>
        </HStack>
      </LayoutFooter>}>
          <LayoutContent padding={0} isScrollable={false}><VStack style={styles.canvas} gap={0}>
            <ReactFlow nodes={renderedNodes} edges={renderedEdges} nodeTypes={nodeTypes} edgeTypes={edgeTypes} style={{ background: 'transparent' }} onNodesChange={onNodesChange} onEdgesChange={onEdgesChange} onConnect={onConnect} isValidConnection={connection => !connectionProblem(connection, nodes, edges)} onNodeClick={selectNode} onNodeDoubleClick={editNode} onPaneClick={() => setSelectedId(null)} defaultViewport={remembered} fitView={!remembered}
              onMoveEnd={(_,pos)=>{try{if(viewportKey)localStorage.setItem(viewportKey,JSON.stringify(pos));}catch{}}} fitViewOptions={{padding:'8%',minZoom:mobile?.72:.84,maxZoom:1,nodes:nodes.slice(0,mobile?1:4)}} nodeExtent={[[-10000, -10000], [10000, 10000]]} multiSelectionKeyCode={null} minZoom={.12} maxZoom={1.6} forceColorMode={mode} deleteKeyCode={['Backspace', 'Delete']} onNodesDelete={deleted => { if (deleted.some(node => node.id === selectedId)) setSelectedId(null); }} proOptions={{ hideAttribution: true }} ariaLabelConfig={{ 'controls.zoomIn.ariaLabel': 'Acercar el lienzo', 'controls.zoomOut.ariaLabel': 'Alejar el lienzo', 'controls.fitView.ariaLabel': 'Ajustar todo el flujo', 'controls.interactive.ariaLabel': 'Bloquear o desbloquear el lienzo', 'minimap.ariaLabel': 'Mapa del flujo' }}>
              <Background variant={BackgroundVariant.Dots} gap={22} size={1} color="var(--lazo-dot)" style={{ background: 'transparent' }} />
              <Controls showInteractive={false} position="bottom-left" />
              {!mobile && <MiniMap nodeColor={node => COLORS[node.data.kind]} nodeStrokeColor="var(--color-border)" pannable zoomable position="bottom-right" style={{ width: '9rem', height: '5.5rem', border: stroke, borderRadius: 'var(--radius-element)', overflow: 'hidden' }} />}
              <Panel position="top-right"><VStack gap={2}>
                <IconButton label="Ver todo el flujo" icon={<Icon icon={Maximize2} size="sm" />} onClick={()=>api.fitView({padding:'12%',duration:motion?300:0})} />
                <IconButton label={motion?'Reducir animaciones':'Activar animaciones'} icon={<Icon icon={motion?Pause:Play} size="sm" />} onClick={()=>setStill(current=>!current)} />
                <IconButton label="Restaurar ejemplo" icon={<Icon icon={RotateCcw} size="sm" />} onClick={()=>setRestoreConfirm(true)} />
              </VStack></Panel>
            </ReactFlow>
          </VStack></LayoutContent>
      </Layout>
    {templates}
    <Drawer isOpen={panel==='rules'} onOpenChange={open=>!open&&setPanel('')} label="Activadores y líneas" width="26rem">
      <Layout height="fill" header={<LayoutHeader padding={3}><DrawerHeader title="Activadores y líneas" onOpenChange={()=>setPanel('')}/></LayoutHeader>} footer={<LayoutFooter padding={3}><Button variant="primary" label="Guardar borrador" isDisabled={serverBusy} onClick={()=>{setPanel('');saveServer();}}/></LayoutFooter>}>
        <LayoutContent padding={3}><VStack gap={3}>
          <TextInput label="Nombre del flujo" value={name} onChange={v=>{setName(v.slice(0,100));mutate();}}/>
          {serverInfo&&<MultiSelector label="Líneas de WhatsApp" value={phoneIds} hasSearch options={serverInfo.numbers.map(n=>({value:n.phoneId,label:numberLabel(n)+(n.mode==='paused'?' · Pausada':n.testOnly?' · Prueba':n.mode==='live'?' · Comercial':' · Manual')}))} onChange={ids=>{setPhoneIds(ids);mutate();}} presentation="adaptive" triggerDisplay="labels" placeholder="Elegir números"/>}
          {nodes.some(n=>n.data.kind==='plan')&&<VStack gap={1} style={styles.note} padding={3}>
            <Text size="sm" weight="semibold">Precios de esta versión</Text>
            {nodes.filter(n=>n.data.kind==='plan').map(n=><Text key={n.id} size="sm">{n.data.value||'Sin plan'} · {n.data.sale.currency} {n.data.sale.price||'Sin importe'}</Text>)}
            <Text size="sm" color="secondary">Ajusta la moneda, el importe y el acceso en cada bloque de plan.</Text>
          </VStack>}
          {nodes.find(n=>n.data.kind==='trigger')?<ActivationFields data={nodes.find(n=>n.data.kind==='trigger').data} onUpdate={patch=>{setNodes(previous=>previous.map(n=>n.data.kind==='trigger'?{...n,data:{...n.data,...patch}}:n));mutate();}}/>:<Text>Añade un bloque de Inicio.</Text>}
        </VStack></LayoutContent>
      </Layout>
    </Drawer>
    <Drawer isOpen={panel==='insert'} onOpenChange={open=>!open&&setPanel('')} label="Insertar bloque" side="start" width="20rem">
      <Layout height="fill" header={<LayoutHeader padding={3}><DrawerHeader title="Insertar en la conexión" onOpenChange={()=>setPanel('')} /></LayoutHeader>}>
        <LayoutContent padding={3}><Palette onAdd={add} count={nodes.length} inserting /></LayoutContent>
      </Layout>
    </Drawer>
    <Drawer isOpen={panel === 'palette'} onOpenChange={open => !open && setPanel('')} label="Biblioteca de bloques" side="start" width="20rem" padding={0}><Layout height="fill" header={<LayoutHeader padding={3}><DrawerHeader title="Bloques del flujo" onOpenChange={() => setPanel('')} /></LayoutHeader>}><LayoutContent padding={3}>{palette}</LayoutContent></Layout></Drawer>
    <Drawer isOpen={panel === 'inspector'} onOpenChange={open => !open && setPanel('')} label="Propiedades del bloque" width="22rem" padding={0}><Layout height="fill" header={<LayoutHeader padding={3}><DrawerHeader title="Configurar bloque" onOpenChange={() => setPanel('')} /></LayoutHeader>}><LayoutContent padding={0}>{inspector}</LayoutContent></Layout></Drawer>
    <Drawer isOpen={panel === 'simulation'} onOpenChange={open => !open && setPanel('')} label="Simular el flujo" width="30rem" padding={0}><Layout height="fill" header={<LayoutHeader padding={4} hasDivider><DrawerHeader title="Prueba tu conversación" subtitle="Una vista previa de cómo avanza el flujo" onOpenChange={() => setPanel('')} /></LayoutHeader>}><LayoutContent padding={0}>{snapshot && <Simulation key={snapshot.name + JSON.stringify(snapshot.nodes)} flow={snapshot} onPath={markSimulation} />}</LayoutContent></Layout></Drawer>
    <Drawer isOpen={panel === 'history'} onOpenChange={open=>!open&&setPanel('')} label="Historial de ejecuciones" width="28rem"><VStack gap={4}><DrawerHeader title="Últimas ejecuciones" subtitle="El mensaje aceptado se comprueba como entregado en Conversaciones." onOpenChange={()=>setPanel('')} /><RunHistory runs={runHistory} onFocus={locateRun} /></VStack></Drawer>
    <Drawer isOpen={isRestoreConfirm} onOpenChange={setRestoreConfirm} label="Restaurar ejemplo" width="24rem"><VStack gap={5}><DrawerHeader title="¿Volver al ejemplo inicial?" onOpenChange={setRestoreConfirm} /><Text>Reemplazará lo que ves en el lienzo. Tu borrador guardado se conserva hasta que vuelvas a guardar.</Text><Button label="Restaurar ejemplo inicial" onClick={restore} /><Button label="Seguir editando" variant="ghost" onClick={() => setRestoreConfirm(false)} /></VStack></Drawer>
  </VStack></Theme>;
}

export default function CanvasEditor() { return <ReactFlowProvider><Editor /></ReactFlowProvider>; }
