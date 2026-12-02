const weekdayMonthFormat=new Intl.DateTimeFormat('en-GB',{weekday:'long',month:'long'});
export function calendarLabel(date){
 const month=date.getMonth();
 const season=month>=2&&month<=4?'SPRING':month>=5&&month<=7?'SUMMER':month>=8&&month<=10?'AUTUMN':'WINTER';
 const parts=weekdayMonthFormat.formatToParts(date);
 const weekday=parts.find(part=>part.type==='weekday').value;
 const monthName=parts.find(part=>part.type==='month').value;
 return [weekday,monthName,season].join(' · ').toUpperCase();
}
