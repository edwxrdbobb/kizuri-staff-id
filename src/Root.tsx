import { useRoute, type Route } from "./app";
import { Shell } from "./components/Shell";
import { Home } from "./views/Home";
import { StaffList } from "./views/StaffList";
import { StaffForm } from "./views/StaffForm";
import { StaffDetail } from "./views/StaffDetail";
import { Check, Verify } from "./views/Verify";
import { Settings } from "./views/Settings";

function Screen({ route }: { route: Route }) {
  switch (route.name) {
    case "staff": return <StaffList filter={route.filter} />;
    case "new": return <StaffForm />;
    case "edit": return <StaffForm id={route.id} />;
    case "view": return <StaffDetail id={route.id} />;
    case "verify": return <Verify />;
    case "check": return <Check token={route.token} />;
    case "settings": return <Settings />;
    default: return <Home />;
  }
}

/** The signed-in app. */
export function Root() {
  const route = useRoute();
  return (
    <Shell route={route}>
      <Screen key={route.name + ("id" in route ? route.id : "")} route={route} />
    </Shell>
  );
}
