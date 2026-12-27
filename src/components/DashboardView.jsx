import {motion,useReducedMotion} from 'framer-motion';
import {Mic,Plus,ArrowDownLeft,ArrowUpRight,Mail,ChevronRight,Users,Clock3} from 'lucide-react';
import {formatINR,formatShortDate,diffDaysFromToday} from '../utils/format';
import {lazy,Suspense} from 'react';
const Activity=lazy(()=>import('./Activity'));
import {Card,Counter,Initials,stagger,rise,Button,Table} from './UI';

export default function DashboardView({transactions, stats:s, recentTransactions, priorityCustomers, customerMap, remainingTrialDays,
  onOpenVoice,onOpenAddUdhaar,onOpenRecordPayment,onSelectCustomer,onOpenReminder,onNavigate}) {
  const count=(n,noun='customer')=>n+' '+noun+(n===1?'':'s');
  const reduced=useReducedMotion();
  const total=s.totalOutstanding+s.totalCollected;
  const percent=total?100*s.totalCollected/total:0;
  const metrics=[
    ['Payments collected',s.totalCollected,count(s.paymentCount,'payment')+' recorded','transactions',ArrowDownLeft],
    ['Overdue amount',s.overdueAmount,count(s.overdueCustomers)+' overdue','recovery',Clock3],
    ['Total customers',s.customerCount,count(s.customerCount-s.activeDueCustomers,'account')+' settled','customers',Users]
  ];
  return <motion.div className="overview" initial="hidden" animate="visible" variants={stagger}>
    <div className="heading">
      <div><h1>Dashboard</h1><p>{new Date().toLocaleDateString('en-IN',{weekday:'long',day:'numeric',month:'long',year:'numeric'})}{Number.isFinite(remainingTrialDays)&&<span className="ml-2 font-medium text-[#214F38]">· {remainingTrialDays} trial day{remainingTrialDays===1?'':'s'} remaining</span>}</p></div>
      <div className="actions">
        <Button onClick={onOpenVoice}><Mic/>Voice entry</Button>
        <Button onClick={()=>onOpenRecordPayment('')}><ArrowDownLeft/>Record payment</Button>
        <Button onClick={()=>onOpenAddUdhaar('')}><Plus/>Add udhaar</Button>
      </div>
    </div>
    <motion.div variants={stagger} className="summaries">
      <Button variants={rise} className="outstanding" onClick={()=>onNavigate('customers')}>
        <svg aria-hidden="true" viewBox="0 0 164 144">
          {Array.from({length:17},(_,i)=><path key={i} d={`M${i*7} -5 l65 65 -90 90`}/>)}
        </svg>
        <span>Total outstanding</span>
        <Counter value={s.totalOutstanding}/>
        <small>Collection progress <b>{Number(percent.toFixed(1))}%</b></small>
        <span className="track"><motion.i initial={reduced?false:{scaleX:0}} animate={{scaleX:percent/100}} transition={{duration:.6}}/></span>
      </Button>
      {metrics.map(([title,value,caption,target,Icon])=>
        <Button key={title} variants={rise} className="metric" onClick={()=>onNavigate(target)}>
          <span><Icon size={17}/>{title}</span>
          <Counter value={value} money={target!=='customers'}/><small>{caption}</small>
        </Button>)}
    </motion.div>
    <motion.div variants={stagger} className="middle">
      <Suspense fallback={<Card className="min-h-72" aria-busy="true"><header><h2>Transaction activity</h2></header></Card>}>
        <Activity transactions={transactions}/>
      </Suspense>
      <Card className="follow">
        <header><h2>Priority collections</h2><Button onClick={()=>onNavigate('recovery')}>View all <ChevronRight/></Button></header>
        {!priorityCustomers.length && <p className="text-center py-16 text-muted">All balances are settled.</p>}
        {priorityCustomers.map(c=><div key={c.id}>
          <Initials name={c.name}/><Button onClick={()=>onSelectCustomer(c.id)}>
            <span className="truncate">{c.name}</span>
            <small className={c.isOverdue?'text-overdue':'text-muted'}>{c.isOverdue?count(c.maxOverdueDays,'day')+' overdue':c.nextDueDate?'Due '+formatShortDate(c.nextDueDate):'No due date'}</small>
          </Button>
          <b>{formatINR(c.balance)}</b>
          <Button aria-label={'Email reminder for '+c.name} title="Email reminder" onClick={()=>onOpenReminder(c)}><Mail size={16}/></Button>
        </div>)}
      </Card>
    </motion.div>
    <Card className="latest">
      <header><h2>Recent transactions</h2><Button onClick={()=>onNavigate('transactions')}>View all <ChevronRight/></Button></header>
      {recentTransactions.length === 0 ? (
            <div className="px-5 py-10 text-center">
              <p className="text-sm text-[#646B66]">No transactions recorded yet.</p>
              <Button
                type="button"
                onClick={() => onOpenAddUdhaar('')}
                className="mt-3 inline-flex items-center gap-1.5 rounded-md bg-[#214F38] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#102C24]"
              >
                <Plus className="h-3.5 w-3.5" />
                Add first entry
              </Button>
            </div>
          ) : (
            <div className="overflow-x-auto clean-scroll">
              <Table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-[#E9EDE6] bg-[#F7F9F5] text-xs font-medium text-[#646B66]">
                    <th className="px-5 py-2.5">Customer</th>
                    <th className="px-4 py-2.5">Type</th>
                    <th className="hidden px-4 py-2.5 sm:table-cell">Date</th><th className="hidden sm:table-cell">Status</th>
                    <th className="px-5 py-2.5 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E9EDE6]">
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
                        className="transition-colors hover:bg-[#F7F9F5]"
                      >
                        <td className="px-5 py-3">
                          <Button
                            type="button"
                            onClick={() => cust && onSelectCustomer(cust.id)}
                            className="font-medium text-[#1C2923] hover:text-[#13674d] hover:underline"
                          >
                            {cust?.name || 'Unknown'}
                          </Button>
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
                        <td className="hidden sm:table-cell">
                          <span className={'state '+(isPastDue?'late':isUdhaar&&cust?.unpaidUdhaarIds?.has(txn.id)?'pending':'')}>
                            {isPastDue?'Overdue':!isUdhaar?'Received':cust?.unpaidUdhaarIds?.has(txn.id)?'Outstanding':'Settled'}
                          </span>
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
              </Table>
            </div>
          )}
        </Card>
  </motion.div>
}
