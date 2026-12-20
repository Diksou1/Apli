FROM node:18-slim

# Instalar dependencias de sistema para Tesseract si es necesario
# (Tesseract.js suele incluir los binarios, pero por si acaso)
# RUN apt-get update && apt-get install -y tesseract-ocr

WORKDIR /app

COPY package*.json ./
RUN npm install --production

COPY . .

# El puerto por defecto de Cloud Run es 8080
ENV PORT=8080
EXPOSE 8080

CMD ["node", "server.js"]
