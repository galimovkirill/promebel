export function isGeneratedReviewReport(path) {
  return /^\.agents\/reviews\/\d{8}-\d{6}-working-tree-review\.md$/.test(path);
}
