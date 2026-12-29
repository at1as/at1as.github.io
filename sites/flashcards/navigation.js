document.addEventListener("keydown", event => {
  if (event.altKey || event.ctrlKey || event.metaKey || event.repeat) return;
  if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
  event.preventDefault();
  const rel = event.key === "ArrowLeft" ? "prev" : "next";
  location.replace(document.querySelector(`nav a[rel="${rel}"]`).href);
});
