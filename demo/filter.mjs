export function filterTasks(tasks, query) {
  const term = query.trim().toLowerCase();
  return tasks.filter(({ title }) => title.toLowerCase().includes(term));
}
