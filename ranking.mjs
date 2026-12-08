const monthFormat = new Intl.DateTimeFormat('sv-SE', {
  year: 'numeric', month: '2-digit', timeZone: 'America/Sao_Paulo'
});

export function monthlyRanking(visits) {
  const months = new Map();
  for (const visit of visits) {
    if (visit.provider !== 'Particular' || visit.status !== 'confirmed' || !visit.student_id) continue;
    const month = monthFormat.format(visit.at);
    if (!months.has(month)) months.set(month, new Map());
    const students = months.get(month);
    const student = students.get(visit.student_id) || {student:visit.student_id, name:visit.name, count:0};
    student.count++;
    students.set(student.student, student);
  }
  const ranking = {};
  for (const [month, students] of months) {
    const rows = [...students.values()].sort((a,b) =>
      b.count-a.count || a.name.localeCompare(b.name,'pt-BR') || a.student-b.student);
    let position = 0;
    rows.forEach((row,index) => {
      if (index === 0 || row.count !== rows[index-1].count) position = index+1;
      row.position = position;
    });
    ranking[month] = rows;
  }
  return ranking;
}
