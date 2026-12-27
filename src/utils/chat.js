import {parseVoiceCommand} from './voiceParser.js';
import {computeCustomerSummary,computeDashboardStats,generateReminderMessage,generateStatementNumber} from './ledger.js';
import {todayISO,addDaysISO,formatINR as rupees} from './format.js';

const languages=['en','hi','mr'];
export const tr=(lang,...strings)=>strings[languages.indexOf(lang)]||strings[0];

export function detect(text, fallback='en'){
  if(/आहे|दाखव|किती|थकबाकी|शिल्लक|पाठव|अहवाल|जोडा|वसुली|जमा करा|उधारी|मिळाले|भरले|आजचा|माझे|करा|सांगा|\b(kiti|aahe|ahe|dakhav|dakhva|kara|pathva|shillak|ahval)\b/iu.test(text))return 'mr';
  if(/है|दिखा|कितन|भेज|बताओ|करो|की |का |को |आज की|\b(kitna|kitni|batao|hai|dikhao|karo|bhejo|ka|ko|ne|se)\b/iu.test(text))return 'hi';
  if(/[\u0900-\u097F]/u.test(text))return fallback==='mr'?'mr':'hi';
  if(/\b(show|what|how|send|record|add|paid|give|check|my)\b/i.test(text))return 'en';
  return fallback;
}

// Local nearest-neighbour intent model. Character trigrams tolerate speech
// transcription differences without transmitting ledger data to a model API.
const examples={
  report:['sales report','summary','report','overview','collections report','how much did we collect','total outstanding','रिपोर्ट','हिसाब दिखाओ','अहवाल','एकूण जमा','वसूली','हिशोब'],
  balance:['balance','how much does owe','dues','outstanding','kitna baki','कितना बाकी','बकाया','बैलेंस','शिल्लक','किती बाकी','थकबाकी','बॅलन्स'],
  payment:['record payment','paid','received','payment','jama','भुगतान','जमा','मिले','मिळाले','भरले','पेमेंट'],
  udhaar:['udhaar','udhar','add credit','borrowed','उधार','उधारी','कर्ज'],
  remind:['reminder','remind','send email','याद दिलाओ','रिमाइंडर','स्मरणपत्र','आठवण','ईमेल']
};
function vector(str){
  const v=new Set();
  for(const word of str.split(/\s+/)){
    const w=' '+word+' ';
    for(let i=0;i<w.length-2;i++)v.add(w.slice(i,i+3));
  }
  return v;
}
const samples=Object.entries(examples).flatMap(([intent,phrases])=>phrases.map(p=>[intent,vector(p)]));
function classify(s){
  if(/don't|do not|cancel|नहीं|मत |नको|रद्द|delete|remove|reverse|not paid|नाही भर/.test(s))return '';
  if(/remind|email|याद दिल|रिमाइंड|स्मरण|आठवण|ईमेल|मेल भेज/.test(s))return 'remind';
  if(/report|summary|overview|total|रिपोर्ट|अहवाल|एकूण|कुल|हिशोब|हिसाब|वसुली|वसूली/.test(s))return 'report';
  if(/balance|owe|how much|baki|baaki|kitn|kiti|कित|बाकी|बकाया|बैलेंस|शिल्लक|थकबाकी|बॅलन्स/.test(s))return 'balance';
  const paid=/paid|payment|received|jama|जमा|भुगतान|मिले|मिळाले|भरले|पेमेंट/.test(s);
  const loan=/udh[ae]+r|borrow|credit|उधार|कर्ज/.test(s);
  if(paid&&loan)return '';
  if(paid)return 'payment';
  if(loan)return 'udhaar';
  const q=vector(s);
  let best=.56,result='';
  for(const [intent,v] of samples){
    const score=[...v].filter(g=>q.has(g)).length/Math.sqrt(q.size*v.size);
    if(score>best){best=score;result=intent}
  }
  return result;
}

export function interpret(text,customers){
  const s=text.toLowerCase().replace(/[०-९]/g,d=>String(d.charCodeAt(0)-2406))
    .replace(/(\d),(?=\d)/g,'$1').replace(/[?!।]/g,' ').trim();
  const plain=s.replace(/([\u0900-\u097f]+?)(?:च्या|ची|चा|ला|ने|कडे|चे|कडून)(?=\s|$)/gu,'$1');
  const parsed=parseVoiceCommand(plain,customers);
  const numbers=s.match(/\d+(?:\.\d+)?/g)||[];
  const words=plain.replace(/पाचशे/g,'500').replace(/दोनशे/g,'200').replace(/शंभर/g,'100').replace(/हजार/g,'thousand').replace(/पाच/g,'five').replace(/दोन/g,'two').replace(/तीन/g,'three');
  const amount=numbers.length?Number(numbers[0]):Number(parseVoiceCommand(words,[]).amount);
  let kind=classify(s);
  if(!amount && /आज|today|month|week|सप्ताह|हफ्त|आठवड|महीन|महिन/.test(s)&&kind==='payment')kind='report';
  const blocked= numbers.length>1 || /[-−]\s*₹?\d|%|\d+\.\d{3}|yesterday|tomorrow|कल |उद्या|काल |last month|last week/.test(s);
  const period=/today|आज|aaj/.test(s)?'day':/week|सप्ताह|हफ्त|आठवड/.test(s)?'week':/month|महीन|महिन/.test(s)?'month':'all';
  return {kind,amount,blocked,period,ids:parsed.candidateCustomers.map(c=>c.id)};
}

export function respond(cmd,data,lang,source,id){
  const t=(...args)=>tr(lang,...args);
  const {kind,amount,blocked,period}=cmd;
  const date=todayISO();
  const rows=data.transactions;
  if(!kind||blocked)return {text:t('Try one request at a time. Use a positive amount and today’s date.','एक बार में एक निर्देश दें। आज की तारीख और सही राशि का उपयोग करें।','एकावेळी एक सूचना द्या. आजची तारीख आणि योग्य रक्कम वापरा.')};
  if(kind==='report'){
    const start=period==='day'?date:period==='week'?addDaysISO(-6):period==='month'?date.slice(0,7)+'-01':'';
    const selected=rows.filter(r=>!start||(r.date>=start&&r.date<=date));
    const total=type=>rupees(selected.reduce((sum,r)=>sum+(r.type===type?Number(r.amount):0),0));
    const stats=computeDashboardStats(data.customers.map(c=>computeCustomerSummary(c,rows)),rows);
    const title={all:t('All time','अब तक','आजपर्यंत'),day:t('Today','आज','आज'),week:t('Last 7 days','पिछले ७ दिन','मागील ७ दिवस'),month:t('This month','इस महीने','या महिन्यात')}[period];
    return {text:[title,t('Udhaar','उधार','उधारी')+'  '+total('udhaar'),t('Collected','प्राप्त भुगतान','जमा')+'  '+total('payment'),t('Current outstanding','अभी बकाया','सध्याची बाकी')+'  '+rupees(stats.totalOutstanding),t('Overdue now','देरी से बकाया','मुदत संपलेली बाकी')+'  '+rupees(stats.overdueAmount)].join('\n')};
  }
  if(['udhaar','payment'].includes(kind)&&(!Number.isFinite(amount)||amount<=0))return {text:t('Include the amount in rupees.','राशि रुपये में लिखें।','रक्कम रुपयांत लिहा.')};
  const person=data.customers.find(c=>c.id===id);
  if(!person)return {text:t('Choose the customer.','ग्राहक चुनें।','ग्राहक निवडा.'),choose:true};
  const customer=computeCustomerSummary(person,rows);
  const {balance,name,email}=customer;
  const summary=name+' · '+t('Balance due','बकाया','बाकी')+' '+rupees(balance);
  if(kind==='balance')return {text:summary};
  const fingerprint=JSON.stringify([kind,amount,date,id,name,email,balance,person.emailConsent,data.dbMode,rows.filter(r=>r.customerId===id).map(r=>[r.id,r.type,r.amount,r.dueDate,r.date])]);
  if(kind==='remind'){
    if(!balance)return {text:summary};
    if(!data.emailConfigured||!email||person.emailConsent===false)return {text:t('Check email setup, customer email and consent in Collections.','कलेक्शन में ईमेल और ग्राहक की अनुमति जाँचें।','कलेक्शनमध्ये ईमेल आणि ग्राहकाची संमती तपासा.')};
    if(data.reminderHistory?.some(r=>r.customerId===id&&r.status==='sent'&&r.date?.slice(0,10)===date))return {text:t('Already reminded today.','आज संदेश भेजा जा चुका है।','आज स्मरणपत्र पाठवले आहे.')};
    const statementNumber=generateStatementNumber(id);
    const messageBody=generateReminderMessage({customer,language:lang,shopName:data.shopProfile?.name,upiId:data.shopProfile?.upiId,statementNumber});
    return {text:summary+'\n'+t('Email with PDF to ','PDF के साथ ईमेल भेजें ','PDF सह ईमेल पाठवा ')+email,preview:messageBody,fingerprint:fingerprint+messageBody,payload:{customerId:id,language:lang,statementNumber,messageBody}};
  }
  const payment=kind==='payment';
  const dueDate=payment?null:addDaysISO(30);
  const display=d=>new Date(d+'T12:00:00').toLocaleDateString(lang+'-IN',{day:'numeric',month:'short',year:'numeric'});
  return {text:[summary,(payment?t('Record payment','भुगतान दर्ज करें','जमा नोंदवा'):t('Add udhaar','उधार जोड़ें','उधारी जोडा'))+' '+rupees(amount),display(date)+(payment?'':' · '+t('Due','देय','मुदत')+' '+display(dueDate))].join('\n'),fingerprint,
    payload:{customerId:id,type:kind,amount,date,dueDate,note:'',source}};
}
