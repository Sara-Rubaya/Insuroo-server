require('dotenv').config();
const express = require('express');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const { MongoClient, ServerApiVersion, ObjectId } = require('mongodb');
const jwt = require('jsonwebtoken');
const Stripe = require('stripe');

const port = process.env.PORT || 3000;
const app = express();


const stripe = Stripe(process.env.STRIPE_SECRET_KEY);
// Middleware
const corsOptions = {
  origin: ['http://localhost:5173', 'http://localhost:5174', 'https://insuroo-client.web.app',         
    'https://insuroo-client.firebaseapp.com'],
  credentials: true,
  optionSuccessStatus: 200,
};
app.use(cors(corsOptions));
app.use(express.json());
app.use(cookieParser());

// JWT verification middleware
const verifyToken = async (req, res, next) => {
  const token = req.cookies?.token;
  if (!token) return res.status(401).send({ message: 'unauthorized access' });

  jwt.verify(token, process.env.ACCESS_TOKEN_SECRET, (err, decoded) => {
    if (err) return res.status(401).send({ message: 'unauthorized access' });
    req.user = decoded;
    next();
  });
};

// MongoDB setup
const client = new MongoClient(process.env.MONGODB_URI, {
  serverApi: {
    version: ServerApiVersion.v1,
    strict: true,
    deprecationErrors: true,
  },
});

async function run() {
  try {
    const db = client.db('insurooDB');
    const blogsCollection = db.collection('blogs');
    const policiesCollection = db.collection('policies');
    const usersCollection = db.collection('users');
    const applicationsCollection = db.collection('applications');
    const agentCollection = client.db("insurooDB").collection("agents");
    const policyApplicationsCollection = db.collection('policyApplications'); 
    const paymentsCollection = db.collection('payments');
    const claimsCollection = db.collection('claims');
    const newsletterCollection = db.collection('newsletter');
    const   assignedCustomersCollection = db.collection('assignedCustomers');


    // JWT routes
    app.post('/jwt', async (req, res) => {
      const email = req.body;
      const token = jwt.sign(email, process.env.ACCESS_TOKEN_SECRET, {
        expiresIn: '365d',
      });
      res
        .cookie('token', token, {
          httpOnly: true,
          secure: process.env.NODE_ENV === 'production',
          sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'strict',
        })
        .send({ success: true, token });
    });

    app.get('/logout', async (req, res) => {
      try {
        res
          .clearCookie('token', {
            maxAge: 0,
            secure: process.env.NODE_ENV === 'production',
            sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'strict',
          })
          .send({ success: true });
      } catch (err) {
        res.status(500).send(err);
      }
    });

    // Check user role by email
app.get('/users/role/:email', async (req, res) => {
  const email = req.params.email;
  const user = await usersCollection.findOne({ email });
  if (user) {
    res.send({ role: user.role });
  } else {
    res.status(404).send({ message: 'User not found' });
  }
});


    // Get user role by email
app.get('/users/role/:email', async (req, res) => {
      try {
        const email = req.params.email;
        if (!email) {
          return res.status(400).send({ error: 'Email is required' });
        }

        const user = await usersCollection.findOne({ email: email });

        if (!user) {
          return res.status(404).send({ error: 'User not found' });
        }

        res.send({ role: user.role || 'customer' });
      } catch (error) {
        console.error('Error fetching user role:', error);
        res.status(500).send({ error: 'Internal Server Error' });
      }
    });

    // Blogs
    app.get('/blogs', async (req, res) => {
      const blogs = await blogsCollection.find().sort({ _id: -1 }).toArray();
      res.send(blogs);
    });

    app.get('/blogs/latest', async (req, res) => {
      const blogs = await blogsCollection.find().sort({ _id: -1 }).limit(4).toArray();
      res.send(blogs);
    });

   app.get('/blogs/:id', async (req, res) => {
  const id = req.params.id;
  const blog = await blogsCollection.findOne({ _id: new ObjectId(id) });
  if (!blog) {
    return res.status(404).send({ message: 'Blog not found' });
  }
  res.send(blog);
});

// Create blog
app.post('/blogs', verifyToken, async (req, res) => {
  try {
    const newBlog = req.body;
    newBlog.publishedAt = new Date();
    newBlog.totalVisit = 0;

    const result = await blogsCollection.insertOne(newBlog);
    res.status(201).send(result);
  } catch (error) {
    res.status(500).send({ message: 'Failed to create blog' });
  }
});

// Update blog
app.put('/blogs/:id', verifyToken, async (req, res) => {
  try {
    const id = req.params.id;
    const updatedBlog = req.body;

    const result = await blogsCollection.updateOne(
      { _id: new ObjectId(id) },
      { $set: updatedBlog }
    );

    res.send(result);
  } catch (error) {
    res.status(500).send({ message: 'Failed to update blog' });
  }
});

// Delete blog
app.delete('/blogs/:id', verifyToken, async (req, res) => {
  try {
    const id = req.params.id;
    const result = await blogsCollection.deleteOne({ _id: new ObjectId(id) });

    res.send(result);
  } catch (error) {
    res.status(500).send({ message: 'Failed to delete blog' });
  }
});


app.patch('/blogs/:id', async (req, res) => {
  const id = req.params.id;
  const filter = { _id: new ObjectId(id) };

  const blog = await blogsCollection.findOne(filter);
  if (!blog) {
    return res.status(404).send({ message: 'Blog not found' });
  }

  const updateDoc = {
    $set: {
      totalVisit: (blog.totalVisit || 0) + 1
    }
  };

  const result = await blogsCollection.updateOne(filter, updateDoc);
  res.send(result);
});



    // Policies
    app.post('/api/policies', async (req, res) => {
  const newPolicy = req.body;
  const result = await policiesCollection.insertOne(newPolicy);
  res.send(result);
});

    app.get('/api/policies', async (req, res) => {
      const result = await policiesCollection.find().sort({ publishedDate: -1 }).toArray();
      res.send(result);
    });

    app.patch('/api/policies/:id/visit', async (req, res) => {
      const id = req.params.id;
      const result = await policiesCollection.updateOne(
        { _id: new ObjectId(id) },
        { $inc: { visits: 1 } }
      );
      res.send(result);
    });

    app.patch('/api/policies/:id/incrementPurchase', async (req, res) => {
  try {
    const id = req.params.id;
    const result = await policiesCollection.updateOne(
      { _id: new ObjectId(id) },
      { $inc: { purchaseCount: 1 } } // ensure you have this field in your policy documents
    );
    res.send(result);
  } catch (error) {
    console.error('Failed to increment purchase count:', error);
    res.status(500).send({ message: 'Failed to update purchase count' });
  }
});


     // API route to get all applications
    app.get('/api/applications', async (req, res) => {
      try {
        const applications = await applicationsCollection.find({}).toArray();
        res.json(applications);
      } catch (err) {
        console.error(err);
        res.status(500).json({ message: 'Failed to fetch applications' });
      }
    });

    // PATCH to update a policy
app.patch('/api/policies/:id', async (req, res) => {
  const id = req.params.id;
  const updated = req.body;
  const result = await policiesCollection.updateOne(
    { _id: new ObjectId(id) },
    { $set: updated }
  );
  res.send(result);
});

// DELETE policy
app.delete('/api/policies/:id', async (req, res) => {
  const id = req.params.id;
  const result = await policiesCollection.deleteOne({ _id: new ObjectId(id) });
  res.send(result);
});



    // GET single policy by ID
app.get('/api/policies/:id', async (req, res) => {
  const id = req.params.id;
  try {
    const result = await policiesCollection.findOne(
      { _id: new ObjectId(id) }
    );

    if (!result) {
      return res.status(404).send({ error: 'Policy not found' });
    }

    // Increase visits count by +1
    await policiesCollection.updateOne(
      { _id: new ObjectId(id) },
      { $inc: { visits: 1 } }
    );

    res.send(result);
  } catch (error) {
    res.status(500).send({ error: 'Failed to fetch policy' });
  }
});


// GET /policies/popular
app.get('/policies/popular', async (req, res) => {
  try {
    const policies = await policiesCollection
      .find()
      .sort({ visits: -1 })
      .limit(6)
      .toArray();
    res.send(policies);
  } catch (error) {
    res.status(500).send({ error: 'Failed to fetch popular policies' });
  }
});



// Submit a policy application
    app.post('/api/policyApplications', async (req, res) => {
      try {
        const policyData = req.body;

        if (!policyData || Object.keys(policyData).length === 0) {
          return res.status(400).send({ message: 'Application data is required' });
        }

        const result = await policyApplicationsCollection.insertOne(policyData);

        if (result.insertedId) {
          res.send({ message: 'Policy application submitted successfully', insertedId: result.insertedId });
        } else {
          res.status(500).send({ message: 'Failed to submit policy application' });
        }
      } catch (error) {
        console.error('Error submitting policy application:', error);
        res.status(500).send({ message: 'Server error submitting policy application' });
      }
    });

  // View policy applications with optional userEmail filter and joined policy title
app.get('/api/policyApplications', async (req, res) => {
  const email = req.query.userEmail;

  let matchCondition = {};
  if (email) {
    matchCondition.userEmail = email;
  }

  try {
    const applications = await policyApplicationsCollection.aggregate([
      { $match: matchCondition },
      {
        $addFields: {
          policyIdObj: { $toObjectId: "$policyId" }
        }
      },
      {
        $lookup: {
          from: 'policies',
          localField: 'policyIdObj',
          foreignField: '_id',
          as: 'policyDetails'
        }
      },
      {
        $unwind: {
          path: '$policyDetails',
          preserveNullAndEmptyArrays: true
        }
      },
      {
        $addFields: {
          policyTitle: '$policyDetails.title',
          basePremiumRate: '$policyDetails.basePremiumRate'
        }
      },
      {
        $project: {
          policyDetails: 0,
          policyIdObj: 0
        }
      }
    ]).toArray();

    res.json(applications);
  } catch (error) {
    console.error('Error fetching policy applications:', error);
    res.status(500).json({ message: 'Server error' });
  }
});






  


    // Update policy application status
    app.patch('/api/policyApplications/:id', async (req, res) => {
      const id = req.params.id;
      const update = req.body;

      try {
        const result = await policyApplicationsCollection.updateOne(
          { _id: new ObjectId(id) },
          { $set: update }
        );
        res.send(result);
      } catch (error) {
        res.status(500).send({ message: 'Failed to update application' });
      }
    });




  //  application form submissions for be an agent
    app.post('/api/applications', async (req, res) => {
      try {
        const applicationData = req.body;

        if (!applicationData || Object.keys(applicationData).length === 0) {
          return res.status(400).send({ message: 'Application data is required' });
        }

        const result = await applicationsCollection.insertOne(applicationData);

        if (result.insertedId) {
          res.send({ message: 'Application submitted successfully', insertedId: result.insertedId });
        } else {
          res.status(500).send({ message: 'Failed to submit application' });
        }
      } catch (error) {
        console.error('Error submitting application:', error);
        res.status(500).send({ message: 'Server error submitting application' });
      }
    });

    // PATCH: Assign Agent to Application
app.patch('/api/applications/:id/assign', async (req, res) => {
  const applicationId = req.params.id;
  const { agentId } = req.body;

  try {
    const result = await applicationsCollection.updateOne(
      { _id: new ObjectId(applicationId) },
      {
        $set: {
          assignedAgentId: agentId,
          status: 'Approved',
          updatedAt: new Date(),
        },
      }
    );
    res.send(result);
  } catch (err) {
    console.error(err);
    res.status(500).send({ message: 'Failed to assign agent' });
  }
});
// PATCH: Reject Application with Feedback
app.patch('/api/applications/:id/reject', async (req, res) => {
  const applicationId = req.params.id;
  const { feedback } = req.body;

  try {
    const result = await applicationsCollection.updateOne(
      { _id: new ObjectId(applicationId) },
      {
        $set: {
          status: 'Rejected',
          rejectionFeedback: feedback,
          updatedAt: new Date(),
        },
      }
    );
    res.send(result);
  } catch (err) {
    console.error(err);
    res.status(500).send({ message: 'Failed to reject application' });
  }
});
// PATCH: Update application status
app.patch('/api/applications/:id', async (req, res) => {
  const { id } = req.params;
  const updateData = req.body;

  const result = await applicationsCollection.updateOne(
    { _id: new ObjectId(id) },
    { $set: updateData }
  );

  res.send(result);
});



    // / POST: Submit Agent Application
// POST: Submit Agent Application
app.post("/api/agents", async (req, res) => {
  try {
    const agentData = req.body;

    // ✅ Add default status before inserting
    agentData.status = "pending";
    agentData.createdAt = new Date();

    const result = await agentCollection.insertOne(agentData);
    res.send({ insertedId: result.insertedId });
  } catch (error) {
    console.error("Error saving agent:", error);
    res.status(500).send({ message: "Failed to submit application" });
  }
});


// GET all approved agents (for dropdown in ManageApplications)
app.post("/api/agents", async (req, res) => {
  try {
    const agentData = {
      ...req.body,
      status: "pending", // Add default status
      createdAt: new Date(),
    };

    const result = await agentCollection.insertOne(agentData);
    res.send({ insertedId: result.insertedId });
  } catch (error) {
    console.error("Error saving agent:", error);
    res.status(500).send({ message: "Failed to submit application" });
  }
});



// Approve agent
app.patch('/api/agents/:id/approve', async (req, res) => {
  const id = req.params.id;
  try {
    const result = await agentCollection.updateOne(
      { _id: new ObjectId(id) },
      { $set: { status: 'approved' } }
    );
    res.send(result);
  } catch (error) {
    res.status(500).send({ message: 'Failed to approve agent' });
  }
});



// PATCH reject agent
app.patch('/api/agents/:id/reject', async (req, res) => {
  const id = req.params.id;
  const { reason } = req.body;

  try {
    const result = await agentCollection.updateOne(
      { _id: new ObjectId(id) },
      {
        $set: {
          status: 'rejected',
          rejectionReason: reason,
        },
      }
    );
    res.send(result);
  } catch (error) {
    res.status(500).send({ message: 'Failed to reject agent' });
  }
});


app.get('/api/agents', async (req, res) => {
  const status = req.query.status;

  const query = status ? { status } : {}; 
  try {
    const agents = await agentCollection.find(query).toArray();
    res.send(agents);
  } catch (error) {
    console.error('Error fetching agents:', error);
    res.status(500).send({ message: 'Failed to fetch agents' });
  }
});


// / PATCH demote agent to customer
app.patch('/api/agents/:id/demote', async (req, res) => {
  try {
    const id = req.params.id;
    const result = await agentCollection.updateOne(
      { _id: new ObjectId(id) },
      { $set: { status: 'customer', demotedAt: new Date() } }
    );
    res.send(result);
  } catch (error) {
    console.error('Failed to demote agent:', error);
    res.status(500).send({ message: 'Failed to demote agent' });
  }
});



// Search agents by email
app.get("/api/agents/search", async (req, res) => {
  const emailQuery = req.query.email;

  if (!emailQuery) {
    return res.status(400).send({ message: "Email query is required" });
  }

  try {
    const agents = await agentCollection
      .find({ email: { $regex: emailQuery, $options: "i" } }) // case-insensitive search
      .toArray();

    res.send(agents);
  } catch (err) {
    console.error("Error searching agents:", err);
    res.status(500).send({ message: "Failed to search agents" });
  }
});





// Check if user is admin
app.get('/users/admin/:email', async (req, res) => {
  const email = req.params.email;
  const user = await usersCollection.findOne({ email });
  res.send({ admin: user?.role === 'admin' });
});

// Check if user is approved agent
app.get('/api/agents/status/:email', async (req, res) => {
  const email = req.params.email;
  const agent = await agentCollection.findOne({ email, status: "approved" });
  res.send({ approved: !!agent });
});


app.get('/api/agents/featured', async (req, res) => {
  try {
    const result = await agentCollection
      .find({ status: 'approved' })
      .limit(3)
      .toArray();

    res.send(result);
  } catch (err) {
    console.error('Error fetching agents:', err);
    res.status(500).send({ error: 'Failed to fetch agents' });
  }
});



app.post('/api/reviews', async (req, res) => {
  try {
    const { applicationId, userEmail, rating, feedback, personalName } = req.body;

    if (!applicationId || !userEmail || !rating) {
      return res.status(400).json({ message: 'Missing required fields' });
    }

    const review = {
      applicationId,
      userEmail,
      rating,
      feedback,
      personalName,
      createdAt: new Date(),
    };

    const result = await db.collection('reviews').insertOne(review);
    res.status(201).json({ message: 'Review saved', reviewId: result.insertedId });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Failed to save review' });
  }
});

 
// Get all users
app.get('/api/users', async (req, res) => {
  try {
    const users = await usersCollection.find().sort({ createdAt: -1 }).toArray();
    res.send(users);
  } catch (err) {
    res.status(500).send({ error: 'Failed to fetch users' });
  }
});

app.post('/api/users', async (req, res) => {
  const user = req.body;

  if (!user.email) {
    return res.status(400).send({ error: 'Email is required' });
  }

  try {
    const existingUser = await usersCollection.findOne({ email: user.email });

    if (existingUser) {
      return res.send({ message: "User already exists", inserted: false });
    }

    const result = await usersCollection.insertOne({
      email: user.email,
      displayName: user.displayName || "Anonymous",
      photoURL: user.photoURL || "",
      role: user.role || "customer",
      createdAt: user.createdAt || new Date(),
    });

    res.send({ inserted: true, result });
  } catch (err) {
    res.status(500).send({ error: 'Failed to save user' });
  }
});


app.get('/users/search', async (req, res) => {
  const email = req.query.email;
  if (!email) {
    return res.status(400).send({ error: 'Email query is required' });
  }

  try {
    const users = await usersCollection
      .find({ email: { $regex: email, $options: 'i' } })
      .toArray();

    res.send(users);
  } catch (error) {
    console.error('Error searching users:', error);
    res.status(500).send({ error: 'Internal server error' });
  }
});



// Delete user (optional)
app.delete('/api/users/:id', async (req, res) => {
  const { id } = req.params;

  try {
    const result = await usersCollection.deleteOne({ _id: new ObjectId(id) });
    res.send(result);
  } catch (err) {
    res.status(500).send({ error: 'Failed to delete user' });
  }
});

// Search user by email (for use in MakeAdmin or filters)
app.get('/api/users/search', async (req, res) => {
  const email = req.query.email;
  if (!email) {
    return res.status(400).send({ error: 'Email query is required' });
  }

  try {
    const users = await usersCollection
      .find({ email: { $regex: email, $options: 'i' } })
      .toArray();

    res.send(users);
  } catch (error) {
    console.error('Error searching users:', error);
    res.status(500).send({ error: 'Internal server error' });
  }
});

app.get('/api/users/email/:email', async (req, res) => {
  const email = req.params.email;
  if (!email) {
    return res.status(400).send({ message: "Email is required" });
  }

  const user = await usersCollection.findOne({ email });
  if (!user) return res.status(404).send({ message: "User not found" });

  res.send(user);
});







 





// ✅ Update user role (admin/user toggle)
app.patch('/api/users/:id/role', async (req, res) => {
  const { id } = req.params;
  const { role } = req.body;
  
  if (!role || !["admin","agent","customer"].includes(role)) {
    return res.status(400).json({ message: "Invalid role value" });
  }
  
  if (!ObjectId.isValid(id)) {
    return res.status(400).json({ message: "Invalid user ID" });
  }
  
  const result = await usersCollection.updateOne(
    { _id: new ObjectId(id) },
    { $set: { role } }
  );
  
  if (result.modifiedCount === 0) {
    return res.status(404).json({ message: "User not found or role unchanged" });
  }
  
  res.json({ modifiedCount: result.modifiedCount });
});



// Assigned applications for agent
app.get('/api/applications/assigned', async (req, res) => {
  const email = req.query.email;
  if (!email) {
    return res.status(400).json({ message: 'Agent email is required' });
  }

  try {
    const applications = await policyApplicationsCollection.aggregate([
      { $match: { assignedAgent: { $regex: `^${email}$`, $options: 'i' } } },
      {
        $addFields: {
          policyIdObj: { $toObjectId: "$policyId" }
        }
      },
      {
        $lookup: {
          from: 'policies',
          localField: 'policyIdObj',
          foreignField: '_id',
          as: 'policyDetails'
        }
      },
      { $unwind: { path: '$policyDetails', preserveNullAndEmptyArrays: true } },
      {
        $project: {
          _id: 1,
          personalName: 1,
          address: 1,
          nid: 1,
          nomineeName: 1,
          nomineeRelationship: 1,
          healthDisclosure: 1,
          userEmail: 1,
          status: 1,
          submittedAt: 1,
          assignedAgent: 1,
          policyTitle: '$policyDetails.title',
          basePremiumRate: '$policyDetails.basePremiumRate'
        }
      }
    ]).toArray();

    res.json(applications);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Internal Server Error' });
  }
});



// Update application status + increase purchaseCount if approved
app.patch('/status/:id', async (req, res) => {
  const { id } = req.params;
  const { status, policyId } = req.body;

  if (!status || !policyId) {
    return res.status(400).json({ message: 'Status and policyId are required' });
  }

  try {
    // Update application status
    await policyApplications.updateOne(
      { _id: new ObjectId(id) },
      { $set: { status } }
    );

    // If approved, increment policy purchase count
    if (status === 'Approved') {
      await policies.updateOne(
        { _id: new ObjectId(policyId) },
        { $inc: { purchaseCount: 1 } }
      );
    }

    res.json({ message: 'Application status updated successfully' });
  } catch (error) {
    console.error('Error updating application status:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
});







app.post('/api/payments', async (req, res) => {
  try {
    const paymentData = req.body;

    const { transactionId, email, amount, policyId, paymentMethod } = paymentData;
    if (!transactionId || !email || !amount || !policyId) {
      return res.status(400).send({ message: 'Missing required payment fields' });
    }

    const finalPayment = {
      ...paymentData,
      status: 'Success', // ✅ status saved properly
      createdAt: new Date(),
    };

    const result = await paymentsCollection.insertOne(finalPayment);
    res.send({ insertedId: result.insertedId });
  } catch (err) {
    console.error('Payment saving error:', err);
    res.status(500).send({ message: 'Failed to save payment', error: err.message });
  }
});




app.get('/api/payments', async (req, res) => {
  try {
    const result = await paymentsCollection.aggregate([
      {
        $addFields: {
          policyIdObj: { $toObjectId: "$policyId" }
        }
      },
      {
        $lookup: {
          from: 'policies',
          localField: 'policyIdObj',
          foreignField: '_id',
          as: 'policyDetails'
        }
      },
      {
        $unwind: {
          path: '$policyDetails',
          preserveNullAndEmptyArrays: true
        }
      },
      {
        $project: {
          _id: 1,
          email: 1,
          amount: 1,
          transactionId: 1,
          paymentMethod: 1,
          createdAt: 1,
          status: 1, // ✅ use saved status from DB
          policyTitle: '$policyDetails.title'
        }
      },
      { $sort: { createdAt: -1 } }
    ]).toArray();

    res.send(result);
  } catch (error) {
    console.error('Error fetching payments:', error);
    res.status(500).send({ message: 'Failed to fetch payments' });
  }
});



app.get('/api/payments/:transactionId', async (req, res) => {
      const { transactionId } = req.params;
      try {
        const result = await paymentsCollection.findOne({ transactionId });
        if (!result) {
          return res.status(404).send({ message: 'Payment not found' });
        }
        res.send(result);
      } catch (error) {
        console.error('Error fetching payment status:', error);
        res.status(500).send({ error: 'Internal Server Error' });
      }
    });


app.get('/api/payments/earnings-over-time', async (req, res) => {
  try {
    const paymentsByDate = await paymentsCollection.aggregate([
      {
        // Group by date only (year-month-day)
        $group: {
          _id: {
            $dateToString: { format: "%Y-%m-%d", date: "$createdAt" }
          },
          totalEarnings: { $sum: "$amount" }
        }
      },
      { $sort: { _id: 1 } }, // sort ascending by date
    ]).toArray();

    res.send(paymentsByDate);
  } catch (error) {
    console.error('Error fetching earnings data:', error);
    res.status(500).send({ message: 'Failed to fetch earnings data' });
  }
});




app.post('/create-payment-intent', async (req, res) => {
  const { amountInCents } = req.body;

  if (!amountInCents || amountInCents <= 0) {
    return res.status(400).send({ message: 'Invalid amount' });
  }

  try {
    const paymentIntent = await stripe.paymentIntents.create({
      amount: amountInCents,
      currency: 'bdt',
      payment_method_types: ['card'],
    });

    res.send({ clientSecret: paymentIntent.client_secret });
  } catch (error) {
    console.error('Stripe error:', error);
    res.status(500).send({ message: 'Stripe payment intent failed' });
  }
});



//claim


app.post('/api/claims', async (req, res) => {
  try {
    const claim = req.body;

    if (!claim.policyId || !claim.userEmail || !claim.reason) {
      return res.status(400).send({ message: 'Missing required fields' });
    }

    claim.claimStatus = claim.claimStatus || 'Pending';
    claim.submittedAt = new Date();

    const result = await claimsCollection.insertOne(claim);
    res.send({ insertedId: result.insertedId });
  } catch (error) {
    console.error('Error submitting claim:', error);
    res.status(500).send({ message: 'Internal Server Error' });
  }
});



app.get('/api/claims', async (req, res) => {
  try {
    const email = req.query.email;
    let query = {};
    if (email) {
      query.userEmail = email;
    }

    const result = await claimsCollection.find(query).toArray();
    res.send(result);
  } catch (err) {
    res.status(500).send({ message: 'Failed to fetch claims' });
  }
});
app.get('/api/claims/:id', async (req, res) => {
  try {
    const id = req.params.id;
    const claim = await claimsCollection.findOne({ _id: new ObjectId(id) });
    if (!claim) {
      return res.status(404).send({ message: 'Claim not found' });
    }
    res.send(claim);
  } catch (error) {
    console.error('Error fetching claim:', error);
    res.status(500).send({ message: 'Failed to fetch claim' });
  }
});

app.patch('/api/claims/:id', async (req, res) => {
  try {
    const id = req.params.id;
    const updateData = req.body;

    const result = await claimsCollection.updateOne(
      { _id: new ObjectId(id) },
      { $set: updateData }
    );

    if (result.matchedCount === 0) {
      return res.status(404).send({ message: 'Claim not found' });
    }

    res.send({ message: 'Claim updated successfully' });
  } catch (error) {
    console.error('Error updating claim:', error);
    res.status(500).send({ message: 'Failed to update claim' });
  }
});


app.delete('/api/claims/:id', async (req, res) => {
  try {
    const id = req.params.id;
    const result = await claimsCollection.deleteOne({ _id: new ObjectId(id) });

    if (result.deletedCount === 0) {
      return res.status(404).send({ message: 'Claim not found' });
    }

    res.send({ message: 'Claim deleted successfully' });
  } catch (error) {
    console.error('Error deleting claim:', error);
    res.status(500).send({ message: 'Failed to delete claim' });
  }
});

app.post('/newsletter', async (req, res) => {
  const { name, email } = req.body;

  if (!name || !email) {
    return res.status(400).send({ message: 'Name and Email are required' });
  }

  try {
    const result = await newsletterCollection.insertOne({
      name,
      email,
      subscribedAt: new Date()
    });
    res.send({ insertedId: result.insertedId });
  } catch (error) {
    console.error('Error saving newsletter subscription:', error);
    res.status(500).send({ message: 'Internal Server Error' });
  }
});


    // User Profile Update
    app.put('/api/users/:email', async (req, res) => {
      const { email } = req.params;
      const { name, photo } = req.body;

      const result = await usersCollection.updateOne(
        { email },
        {
          $set: {
            displayName: name,
            photoURL: photo,
            updatedAt: new Date(),
          },
        },
        { upsert: true }
      );

      res.send(result);
    });

    // Confirm DB connection
    // await client.db('admin').command({ ping: 1 });
    // console.log('Pinged your deployment. Connected to MongoDB!');
  } finally {
    // client will remain connected during app run
  }
}
run().catch(console.dir);

// Default route
app.get('/', (req, res) => {
  res.send('Hello from Insuroo Server...');
});

// Start server
app.listen(port, () => {
  console.log(`Insuroo is running on port ${port}`);
});