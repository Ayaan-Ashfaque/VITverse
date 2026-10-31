const creators = {
  ayaan: { name: "Ayaan Ashfaque", initials: "AA" },
  anurima: { name: "Anurima Singh", initials: "AS" },
};

const requested = new URLSearchParams(location.search).get("person");
const creator = creators[requested] || { name: "a VITverse creator", initials: "V" };
document.title = `${creator.name} · VITverse`;
document.querySelector("#creator-name").textContent = creator.name;
document.querySelector("#creator-avatar").textContent = creator.initials;
document.querySelector("#lost-message").textContent = `The page for ${creator.name} could not be found at this address.`;
