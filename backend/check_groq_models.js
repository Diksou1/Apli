const Groq = require('groq-sdk');
require('dotenv').config();

const groq = new Groq({
    apiKey: process.env.GROQ_API_KEY
});

async function main() {
    try {
        console.log("🔍 Consultando modelos disponibles en Groq...");
        const models = await groq.models.list();

        console.log("\n✅ Modelos disponibles:");
        console.log("------------------------");

        // Filtrar y mostrar
        models.data.forEach(model => {
            console.log(`- ${model.id} (Dueño: ${model.owned_by})`);
        });

        console.log("\n------------------------");
        console.log("Buscando modelos con capacidad de 'vision' o 'llama-3.2'...");
        const visionModels = models.data.filter(m => m.id.includes('vision') || m.id.includes('3.2'));

        if (visionModels.length > 0) {
            console.log("✨ Posibles modelos de visión encontrados:");
            visionModels.forEach(m => console.log(`   👉 ${m.id}`));
        } else {
            console.log("⚠️ No se encontraron modelos con 'vision' o '3.2' en el nombre.");
        }

    } catch (error) {
        console.error("Error al consultar modelos:", error);
    }
}

main();
