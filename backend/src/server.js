
import 'dotenv/config'
import app from './app.js'
import connectDatabase from './config/database.js'

const PORT = process.env.PORT || 5000

try {
  await connectDatabase()
  const server = app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`)
  })

  server.on('error', (error) => {
    console.error('Failed to start server:', error.message)
    process.exit(1)
  })
} catch (error) {
  console.error('Failed to connect to MongoDB:', error.message)
  process.exit(1)
}
