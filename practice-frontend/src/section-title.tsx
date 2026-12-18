import { useEffect } from "react";

export function SectionTitle() {
  useEffect(() => {
    const section = decodeURIComponent(location.hash.slice(1));
    const title = document.getElementById("section-title");
    if (title) {
      title.outerHTML = `<h2 id="section-title">${section}</h2>`;
    }
  }, []);
  return <h2 id="section-title">Section</h2>;
}
