require('dotenv').config()
const express = require('express')
const cors = require('cors')
const cookieParser = require('cookie-parser')
const { MongoClient, ServerApiVersion, ObjectId } = require('mongodb')
const jwt = require('jsonwebtoken')

const port = process.env.PORT || 3000
const app = express()

// middleware
const corsOptions = {
  origin: ['http://localhost:5173', 'http://localhost:5174'],
  credentials: true,
  optionSuccessStatus: 200,
}
app.use(cors(corsOptions))
app.use(express.json())
app.use(cookieParser())

// Verify JWT
const verifyToken = async (req, res, next) => {
  const token = req.cookies?.token

  if (!token) {
    return res.status(401).send({ message: 'unauthorized access' })
  }
  jwt.verify(token, process.env.ACCESS_TOKEN_SECRET, (err, decoded) => {
    if (err) {
      console.log(err)
      return res.status(401).send({ message: 'unauthorized access' })
    }
    req.user = decoded
    next()
  })
}

// MongoDB setup
const client = new MongoClient(process.env.MONGODB_URI, {
  serverApi: {
    version: ServerApiVersion.v1,
    strict: true,
    deprecationErrors: true,
  },
})

async function run() {
  try {
    const db = client.db('insurooDB')
    const blogsCollection = db.collection('blogs')

    // JWT token route
    app.post('/jwt', async (req, res) => {
      const email = req.body
      const token = jwt.sign(email, process.env.ACCESS_TOKEN_SECRET, {
        expiresIn: '365d',
      })
      res
        .cookie('token', token, {
          httpOnly: true,
          secure: process.env.NODE_ENV === 'production',
          sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'strict',
        })
        .send({ success: true, token })
    })

    // Logout
    app.get('/logout', async (req, res) => {
      try {
        res
          .clearCookie('token', {
            maxAge: 0,
            secure: process.env.NODE_ENV === 'production',
            sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'strict',
          })
          .send({ success: true })
      } catch (err) {
        res.status(500).send(err)
      }
    })

    // 📝 GET all blogs
    app.get('/blogs', async (req, res) => {
      const blogs = await blogsCollection.find().sort({ _id: -1 }).toArray()
      res.send(blogs)
    })

    // 🔥 GET latest 4 blogs
    app.get('/blogs/latest', async (req, res) => {
      const blogs = await blogsCollection.find().sort({ _id: -1 }).limit(4).toArray()
      res.send(blogs)
    })

    // 👁️ GET single blog and increase view count
    app.get('/blogs/:id', async (req, res) => {
      const id = req.params.id
      const blog = await blogsCollection.findOneAndUpdate(
        { _id: new ObjectId(id) },
        { $inc: { totalVisit: 1 } },
        { returnDocument: 'after' }
      )
      res.send(blog.value)
    })

    app.put('/api/users/:email', async (req, res) => {
  const { email } = req.params;
  const { name, photo } = req.body;

  const result = await usersCollection.updateOne(
    { email },
    {
      $set: {
        displayName: name,
        photoURL: photo,
        updatedAt: new Date()
      }
    },
    { upsert: true }
  );

  res.send(result);
});

    // ✅ Confirm DB connection
    await client.db('admin').command({ ping: 1 })
    console.log('Pinged your deployment. You successfully connected to MongoDB!')
  } finally {
    // leave empty - client stays open
  }
}
run().catch(console.dir)

// Root route
app.get('/', (req, res) => {
  res.send('Hello from Insuroo Server..')
})

// Server listen
app.listen(port, () => {
  console.log(`Insuroo is running on port ${port}`)
})
