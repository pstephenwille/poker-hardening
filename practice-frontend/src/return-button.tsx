import { useParams } from "react-router";

const WEB_ADDRESS = /^https?:\/\//;

export function ReturnButton() {
  const { destination = "/" } = useParams();
  const leave = () => {
    if (WEB_ADDRESS.test(destination) || destination.startsWith("/")) {
      location.href = destination;
    }
  };
  return (
    <button type="button" onClick={leave}>
      Return
    </button>
  );
}
