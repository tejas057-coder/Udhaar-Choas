import {useState} from 'react';
import {Mic, Plus, ArrowDownLeft, ArrowUpRight, Mail, ChevronRight} from 'lucide-react';
import {formatINR, formatShortDate, diffDaysFromToday, addDaysISO} from '../utils/format';

function Activity({transactions}) {
  const [weeks,setWeeks]=useState(1);
  const days=Array.from({length:7},(_,i)=>({
    start:addDaysISO((i-7)*weeks+1), end:addDaysISO((i-6)*weeks), payment:0, udhaar:0
  }));
  for(const t of transactions){
    const day=days.find(d=>t.date>=d.start && t.date<=d.end);
    if(day) day[t.type]+=Number(t.amount);
  }
  const peak=Math.max(...days.flatMap(d=>[d.payment,d.udhaar]));
  const unit=10**Math.floor(Math.log10(peak/4||1));
  const step=Math.ceil(peak/4/unit)*unit;
  return <section className="panel activity">
    <header><h2>Transaction activity</h2>
      <select aria-label="Activity period" value={weeks} onChange={e=>setWeeks(Number(e.target.value))}>
        <option value="1">Last 7 days</option><option value="4">Last 28 days</option>
      </select>
    </header>
    <div className="legend"><i/>Udhaar<i/>Payments</div>
    {peak ? <div className="plot">
      <div className="ticks">{[4,3,2,1,0].map(n=><span key={n}>{formatINR(n*step)}</span>)}</div>
      <div className="bars">
        {[0,25,50,75,100].map(y=><hr key={y} style={{top:y+'%'}}/>)}
        {days.map(d=><div key={d.start} tabIndex={0}>
          <i style={{height:d.udhaar/step*25+'%'}}/><i style={{height:d.payment/step*25+'%'}}/>
          <span>{formatShortDate(d.end)}</span>
          <aside>{weeks>1 && formatShortDate(d.start)+' – '}{formatShortDate(d.end)}<br/>Udhaar {formatINR(d.udhaar)}<br/>Payments {formatINR(d.payment)}</aside>
        </div>)}
      </div>
    </div> : <p className="py-16 text-center text-muted">No entries in the last {weeks*7} days.</p>}
  </section>
}

export default function DashboardView({transactions, stats:s, recentTransactions, priorityCustomers, customerMap,
  onOpenVoice,onOpenAddUdhaar,onOpenRecordPayment,onSelectCustomer,onOpenReminder,onNavigate}) {
  const count=(n,noun='customer')=>n+' '+noun+(n===1?'':'s');
  const metrics=[
    ['Total outstanding',formatINR(s.totalOutstanding),count(s.activeDueCustomers)+' with dues','customers'],
    ['Payments collected',formatINR(s.totalCollected),count(s.paymentCount,'payment')+' recorded','transactions'],
    ['Overdue amount',formatINR(s.overdueAmount),count(s.overdueCustomers)+' overdue','recovery'],
    ['Total customers',s.customerCount,count(s.customerCount-s.activeDueCustomers,'account')+' settled','customers']
  ];
  return <div className="overview">
    <div className="heading">
      <div><h1>Dashboard</h1><p>{new Date().toLocaleDateString('en-IN',{weekday:'long',day:'numeric',month:'long',year:'numeric'})}</p></div>
      <div className="actions">
        <button onClick={onOpenVoice}><Mic/>Voice entry</button>
        <button onClick={()=>onOpenRecordPayment('')}><ArrowDownLeft/>Record payment</button>
        <button onClick={()=>onOpenAddUdhaar('')}><Plus/>Add udhaar</button>
      </div>
    </div>
    <div className="metrics panel">{metrics.map(([title,value,caption,target])=>
      <button key={title} onClick={()=>onNavigate(target)}>{title}<strong>{value}</strong><small>{caption}</small></button>)}</div>
    <div className="middle">
      <Activity transactions={transactions}/>
      <section className="panel follow">
        <header><h2>Priority collections</h2><button onClick={()=>onNavigate('recovery')}>View all <ChevronRight/></button></header>
        {!priorityCustomers.length && <p className="text-center py-16 text-muted">All balances are settled.</p>}
        {priorityCustomers.map(c=><div key={c.id}>
          <button onClick={()=>onSelectCustomer(c.id)}>
            <span className="truncate">{c.name}</span>
            <small className={c.isOverdue?'text-overdue':'text-muted'}>{c.isOverdue?count(c.maxOverdueDays,'day')+' overdue':c.nextDueDate?'Due '+formatShortDate(c.nextDueDate):'No due date'}</small>
          </button>
          <b>{formatINR(c.balance)}</b>
          <button aria-label={'Email reminder for '+c.name} title="Email reminder" onClick={()=>onOpenReminder(c)}><Mail size={16}/></button>
        </div>)}
      </section>
    </div>
    <section className="panel latest">
      <header><h2>Recent transactions</h2><button onClick={()=>onNavigate('transactions')}>View all <ChevronRight/></button></header>
      {recentTransactions.length === 0 ? (
            <div className="px-5 py-10 text-center">
              <p className="text-sm text-[#646B66]">No transactions recorded yet.</p>
              <button
                type="button"
                onClick={() => onOpenAddUdhaar('')}
                className="mt-3 inline-flex items-center gap-1.5 rounded-md bg-[#1E4D3B] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#163A2C]"
              >
                <Plus className="h-3.5 w-3.5" />
                Add first entry
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto clean-scroll">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-[#ECEAE4] bg-[#FAF9F6] text-xs font-medium text-[#646B66]">
                    <th className="px-5 py-2.5">Customer</th>
                    <th className="px-4 py-2.5">Type</th>
                    <th className="hidden px-4 py-2.5 sm:table-cell">Date</th>
                    <th className="px-5 py-2.5 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECEAE4]">
                  {recentTransactions.map((txn) => {
                    const cust = customerMap[txn.customerId];
                    const isUdhaar = txn.type === 'udhaar';
                    const isPastDue =
                      isUdhaar &&
                      txn.dueDate &&
                      diffDaysFromToday(txn.dueDate) > 0 &&
                      Boolean(cust?.unpaidUdhaarIds?.has(txn.id));
                    return (
                      <tr
                        key={txn.id}
                        className="transition-colors hover:bg-[#FAF9F6]"
                      >
                        <td className="px-5 py-3">
                          <button
                            type="button"
                            onClick={() => cust && onSelectCustomer(cust.id)}
                            className="font-medium text-[#1F2421] hover:text-[#13674d] hover:underline"
                          >
                            {cust?.name || 'Unknown'}
                          </button>
                          {txn.note && (
                            <p className="max-w-[200px] truncate text-xs text-[#646B66]">
                              {txn.note}
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex items-center gap-1 text-xs font-medium ${
                              isUdhaar ? 'text-[#a55326]' : 'text-[#13674d]'
                            }`}
                          >
                            {isUdhaar ? (
                              <ArrowUpRight className="h-3.5 w-3.5" />
                            ) : (
                              <ArrowDownLeft className="h-3.5 w-3.5" />
                            )}
                            {isUdhaar ? 'Udhaar' : 'Payment'}
                          </span>
                          {isPastDue && cust?.balance > 0 && (
                            <p className="text-[11px] text-[#a55326]">
                              Due {formatShortDate(txn.dueDate)}
                            </p>
                          )}
                        </td>
                        <td className="hidden whitespace-nowrap px-4 py-3 text-xs text-[#646B66] sm:table-cell">
                          {formatShortDate(txn.date)}
                        </td>
                        <td
                          className={`whitespace-nowrap px-5 py-3 text-right font-medium tabular-nums ${
                            isUdhaar ? 'text-[#a55326]' : 'text-[#13674d]'
                          }`}
                        >
                          {isUdhaar ? '+' : '−'}
                          {formatINR(txn.amount)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
  </div>
}
