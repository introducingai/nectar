function showReviewDates() {
  const now = Date.now();
  for (const label of document.querySelectorAll('[data-review-by]')) {
    const due = label.dataset.reviewBy;
    label.textContent = now >= Date.parse(due+'T00:00:00Z')
      ? 'Review overdue since '+due+' UTC' : 'Recheck by '+due+' UTC';
  }
}
showReviewDates();
document.addEventListener('visibilitychange', showReviewDates);
window.addEventListener('pageshow', showReviewDates);
