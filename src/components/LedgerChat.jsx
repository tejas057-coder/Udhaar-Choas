import {useEffect,useRef,useState} from 'react';
import {AnimatePresence,motion} from 'framer-motion';
import {ArrowUp,MessageCircle,Mic,Square,Volume2,VolumeX,X,AudioLines} from 'lucide-react';
import {Button,Waveform,spring} from './UI';
import useDialog from './useDialog';
import {api} from '../utils/api';
import {createSpeechRecognition,isSpeechRecognitionSupported} from '../utils/voiceParser';
import {detect,interpret,respond,tr} from '../utils/chat';
import './chat.css';

export default function LedgerChat({language,onSnapshot,onTransaction,onReminder}){
  const [open,setOpen]=useState(false);
  const [mode,setMode]=useState('auto');
  const [lang,setLang]=useState(language||'en');
  const [messages,setMessages]=useState([]);
  const [input,setInput]=useState('');
  const [review,setReview]=useState(null);
  const [busy,setBusy]=useState(false);
  const [listening,setListening]=useState(false);
  const [sound,setSound]=useState(false);
  const mic=useRef(null),lock=useRef(false),log=useRef(null),field=useRef(null);
  const synth=window.speechSynthesis;
  const t=(...args)=>tr(lang,...args);
  const close=()=>{
    if(lock.current)return;
    const recognition=mic.current;
    mic.current=null;
    recognition?.abort();
    synth?.cancel();
    setListening(false);
    setReview(null);
    setOpen(false);
  };
  const panel=useDialog(open,close);
  useEffect(()=>()=>{const r=mic.current;mic.current=null;r?.abort()},[]);
  useEffect(()=>{
    if(log.current)log.current.scrollTop=log.current.scrollHeight;
  },[messages,review,open,busy]);

  function speak(text,locale){
    if(!synth)return;
    synth.cancel();
    const voice=new SpeechSynthesisUtterance(text.replaceAll('₹',tr(locale,' rupees ',' रुपये ',' रुपये ')));
    voice.lang=locale+'-IN';
    synth.speak(voice);
  }
  function add(text,locale,user=false){
    setMessages(m=>[...m.slice(-39),{text,locale,user,id:crypto.randomUUID()}]);
    if(!user&&sound)speak(text,locale);
  }

  async function run(text,source='manual',choice=null,confirm=false){
    if(lock.current||!text.trim())return;
    lock.current=true;
    setBusy(true);
    const locale=choice?.locale||(mode==='auto'?detect(text,lang):mode);
    const local=(...args)=>tr(locale,...args);
    setLang(locale);
    setReview(null);
    if(!choice){add(text,locale,true);setInput('')}
    try{
      const data=await api.bootstrap();
      if(!Array.isArray(data.customers)||!Array.isArray(data.transactions))throw Error();
      onSnapshot(data);
      const cmd=choice?.cmd||interpret(text,data.customers);
      const id=choice?.id||(cmd.ids.length===1?cmd.ids[0]:null);
      const result=respond(cmd,data,locale,source,id);
      if(confirm){
        if(!result.payload||result.fingerprint!==choice.fingerprint){
          add(local('Account changed. Please ask again.','खाता बदल गया है। फिर पूछें।','खाते बदलले आहे. पुन्हा विचारा.'),locale);
          return;
        }
        if(cmd.kind==='remind')await onReminder(result.payload);
        else if(await onTransaction(result.payload)===false)throw Error();
        add(local('Done','पूरा हुआ','पूर्ण झाले')+' · '+result.text.split('\n')[0].split(' · ')[0]+' · '+
          (cmd.kind==='remind'?local('Reminder sent','ईमेल भेजा गया','ईमेल पाठवला'):local('Entry saved','एंट्री दर्ज हुई','नोंद जतन केली')),locale);
      }else if(result.choose||result.payload){
        const options=data.customers.filter(c=>!cmd.ids.length||cmd.ids.includes(c.id));
        if(!options.length){add(local('Add a customer first.','पहले ग्राहक जोड़ें।','आधी ग्राहक जोडा.'),locale);return}
        setReview({...result,options,locale,id,source,cmd,query:text});
        if(sound)speak(result.text,locale);
      }else add(result.text,locale);
    }catch{
      add(confirm?local('Could not verify completion. Check the ledger or reminder history before retrying.','पुष्टि नहीं हुई। फिर से कोशिश करने से पहले खाता या संदेश इतिहास देखें।','खात्री झाली नाही. पुन्हा प्रयत्न करण्यापूर्वी खाते किंवा संदेश तपासा.'):local('Cannot load the ledger. Check the connection.','खाता नहीं खुला। कनेक्शन जाँचें।','खाते उघडले नाही. कनेक्शन तपासा.'),locale);
    }finally{lock.current=false;setBusy(false)}
  }

  function record(){
    if(mic.current){mic.current.stop();return}
    synth?.cancel();
    const failed=()=>add(t('Microphone unavailable. Type your request below.','माइक उपलब्ध नहीं है। नीचे लिखें।','माइक उपलब्ध नाही. खाली लिहा.'),lang);
    try{
      const r=createSpeechRecognition(lang+'-IN');
      if(!r){failed();return}
      mic.current=r;
      let final='',partial='';
      r.onstart=()=>{if(mic.current===r)setListening(true)};
      r.onresult=e=>{
        if(mic.current!==r)return;
        final='';partial='';
        for(const part of Array.from(e.results)){
          if(part.isFinal)final+=part[0].transcript;
          else partial+=part[0].transcript;
        }
        setInput(final+partial);
      };
      r.onerror=()=>{if(mic.current===r){mic.current=null;setListening(false);failed()}};
      r.onend=()=>{
        if(mic.current!==r)return;
        mic.current=null;setListening(false);
        if(final.trim())run(final.trim(),'voice');
        else if(!partial)add(t('No speech detected.','आवाज़ नहीं मिली।','आवाज ऐकू आला नाही.'),lang);
      };
      r.start();
    }catch{mic.current=null;setListening(false);failed()}
  }

  const prompts=[t('Check balance','बकाया बताओ','शिल्लक दाखवा'),t('Add udhaar','उधार जोड़ें','उधारी जोडा'),t('Record payment','भुगतान दर्ज करो','जमा करा'),t('Today’s report','आज की रिपोर्ट','आजचा अहवाल'),t('Send reminder','रिमाइंडर भेजो','स्मरणपत्र पाठवा')];
  const cancel=t('Cancel','रद्द करें','रद्द करा');
  return <>
    {!open&&<Button className="chat-launch" aria-label="Open ledger assistant" onClick={()=>setOpen(true)}>
      <MessageCircle size={20}/><span>{t('Ask UdhaarEase','सहायक','मदतनीस')}</span>
    </Button>}
    <AnimatePresence>{open&&<motion.div className="chat-backdrop" initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}} onClick={close}>
      <motion.section role="dialog" tabIndex={-1} ref={panel} aria-modal="true" aria-label="Ledger assistant" className="assistant"
        initial={{y:22,scale:.97}} animate={{y:0,scale:1}} exit={{y:14,opacity:0}} transition={spring} onClick={e=>e.stopPropagation()}>
        <header><AudioLines/><strong>UdhaarEase</strong>
          {synth&&<Button aria-label="Speak replies" aria-pressed={sound} disabled={listening} onClick={()=>{synth.cancel();setSound(!sound)}}>{sound?<Volume2/>:<VolumeX/>}</Button>}
          <Button disabled={busy} aria-label="Close assistant" onClick={close}><X/></Button>
        </header>
        <nav><select disabled={!!review||busy||listening} aria-label="Assistant language" value={mode} onChange={e=>{setMode(e.target.value);if(e.target.value!=='auto')setLang(e.target.value)}}>
          <option value="auto">Auto</option><option value="en">English</option><option value="hi">हिन्दी</option><option value="mr">मराठी</option>
        </select><span>{t('Microphone','माइक','माइक')} · {lang.toUpperCase()}-IN</span></nav>
        <div className="chat-log" ref={log} aria-live="polite">
          <h2>{t('How can I help?','मैं क्या मदद करूँ?','मी काय मदत करू?')}</h2>
          <p>{t('Use a customer name and amount for entries. Choose a language for dictation.','एंट्री के लिए नाम और राशि बताएं। बोलने के लिए भाषा चुनें।','नोंदीसाठी नाव व रक्कम सांगा. बोलण्यासाठी भाषा निवडा.')}</p>
          <div className="prompts">{prompts.map((p,i)=><Button key={p} disabled={busy||!!review||listening} onClick={()=>{
            if(i===3)run(p);
            else {setInput(p+' ');field.current.focus()}
          }}>{p}</Button>)}</div>
          {messages.map(m=><motion.article key={m.id} lang={m.locale} initial={{opacity:0,y:5}} animate={{opacity:1,y:0}} className={m.user?'mine':''}>{m.text}
            {!m.user&&synth&&<Button aria-label="Read aloud" disabled={listening} onClick={()=>speak(m.text,m.locale)}><Volume2 size={15}/></Button>}
          </motion.article>)}
          {busy&&<p role="status">{t('Please wait…','कृपया रुकें…','कृपया थांबा…')}</p>}
          {review&&<div className="chat-review">
            <strong>{review.text}</strong>
            {review.choose?<select aria-label="Choose customer" defaultValue="" onChange={e=>run(review.query,review.source,{...review,id:e.target.value})}>
              <option value="" disabled>{t('Select customer','ग्राहक चुनें','ग्राहक निवडा')}</option>
              {review.options.map(c=><option key={c.id} value={c.id}>{c.name} · {c.phone||c.email||c.id.slice(-5)}</option>)}
            </select>:<>
              {review.preview&&<details><summary>{t('Email preview','ईमेल देखें','ईमेल पाहा')}</summary>{review.preview}</details>}
              <Button className="approve" onClick={()=>run(review.query,review.source,review,true)}>{review.preview?t('Confirm & send email','पुष्टि कर ईमेल भेजें','खात्री करून ईमेल पाठवा'):t('Confirm & save','पुष्टि कर दर्ज करें','खात्री करून नोंदवा')}</Button>
            </>}
            <Button onClick={()=>{synth?.cancel();setReview(null);add(t('Cancelled','रद्द किया','रद्द केले'),lang)}}>{cancel}</Button>
          </div>}
        </div>
        {listening&&<Waveform listening/>}
        <form onSubmit={e=>{e.preventDefault();if(!busy&&!review&&!listening)run(input.trim())}}>
          {isSpeechRecognitionSupported()&&<Button disabled={busy||!!review||(!listening&&!!input.trim())} aria-label={listening?'Stop listening':'Start listening'} onClick={record}>{listening?<Square/>:<Mic/>}</Button>}
          <input ref={field} disabled={busy||!!review||listening} maxLength={300} aria-label="Message" placeholder={t('Ask about your ledger…','खाते के बारे में पूछें…','खात्याबद्दल विचारा…')} value={input} onChange={e=>setInput(e.target.value)}/>
          <Button type="submit" aria-label="Send command" disabled={busy||!!review||listening||!input.trim()}><ArrowUp/></Button>
        </form>
      </motion.section>
    </motion.div>}</AnimatePresence>
  </>
}
