import type { User, Session, Message, ContextFile, SessionContextFile, GPUMetrics } from './types';

export const mockUsers: User[] = [
  {
    id: '1',
    email: 'user@company.com',
    name: 'Demo User',
    role: 'user',
    avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=user'
  }
];

export const mockSessions: Session[] = [
  {
    id: 'session-1',
    title: 'Project Architecture Discussion',
    createdAt: '2026-07-01T10:00:00Z',
    updatedAt: '2026-07-02T08:30:00Z',
    messageCount: 12
  },
  {
    id: 'session-2',
    title: 'API Integration Help',
    createdAt: '2026-06-30T14:00:00Z',
    updatedAt: '2026-06-30T16:45:00Z',
    messageCount: 8
  },
  {
    id: 'session-3',
    title: 'Code Review Questions',
    createdAt: '2026-06-28T09:00:00Z',
    updatedAt: '2026-06-28T11:20:00Z',
    messageCount: 15
  },
  {
    id: 'session-4',
    title: 'Documentation Draft',
    createdAt: '2026-06-25T13:00:00Z',
    updatedAt: '2026-06-25T15:00:00Z',
    messageCount: 6
  },
  {
    id: 'session-5',
    title: 'Bug Investigation',
    createdAt: '2026-06-20T10:00:00Z',
    updatedAt: '2026-06-20T12:30:00Z',
    messageCount: 20
  }
];

export const mockMessages: Record<string, Message[]> = {
  'session-1': [
    {
      id: 'msg-1',
      sessionId: 'session-1',
      role: 'user',
      content: 'Can you help me design a microservices architecture for our new e-commerce platform?',
      createdAt: '2026-07-01T10:00:00Z',
      tokens: 18
    },
    {
      id: 'msg-2',
      sessionId: 'session-1',
      role: 'assistant',
      content: `# Microservices Architecture for E-commerce Platform

I'd be happy to help you design a robust microservices architecture. Here's a comprehensive approach:

## Core Services

1. **User Service** - Authentication, user profiles, preferences
2. **Product Service** - Catalog, inventory, pricing
3. **Order Service** - Order processing, status tracking
4. **Payment Service** - Payment processing, refunds
5. **Notification Service** - Email, SMS, push notifications

## Architecture Patterns

- **API Gateway** for routing and authentication
- **Event-driven communication** using message queues
- **Database per service** pattern for isolation
- **Circuit breaker** for fault tolerance

\`\`\`typescript
// Example service structure
interface ProductService {
  getProduct(id: string): Promise<Product>;
  updateInventory(itemId: string, delta: number): Promise<void>;
}
\`\`\`

Would you like me to elaborate on any specific service?`,
      createdAt: '2026-07-01T10:01:00Z',
      tokens: 156
    },
    {
      id: 'msg-3',
      sessionId: 'session-1',
      role: 'user',
      content: 'What about the database choices? Should we use SQL or NoSQL?',
      createdAt: '2026-07-01T10:02:00Z',
      tokens: 15
    },
    {
      id: 'msg-4',
      sessionId: 'session-1',
      role: 'assistant',
      content: `Great question! The choice depends on each service's needs:

## Recommended Database Strategy

| Service | Database | Reason |
|---------|----------|--------|
| User Service | PostgreSQL | ACID compliance for user data |
| Product Service | MongoDB | Flexible product schemas |
| Order Service | PostgreSQL | Transactional integrity |
| Payment Service | PostgreSQL | Financial data requires ACID |

## Key Considerations

1. **Consistency vs Availability** - Financial services need strong consistency
2. **Schema flexibility** - Products may have varying attributes
3. **Query patterns** - Read-heavy vs write-heavy workloads

\`\`\`yaml
# Example docker-compose for local development
services:
  postgres:
    image: postgres:15
    environment:
      POSTGRES_DB: orders
  mongodb:
    image: mongo:6
\`\`\`

The hybrid approach gives you the best of both worlds!`,
      createdAt: '2026-07-01T10:03:00Z',
      tokens: 142
    }
  ],
  'session-2': [
    {
      id: 'msg-5',
      sessionId: 'session-2',
      role: 'user',
      content: 'How do I integrate with the Stripe API for subscription billing?',
      createdAt: '2026-06-30T14:00:00Z',
      tokens: 12
    },
    {
      id: 'msg-6',
      sessionId: 'session-2',
      role: 'assistant',
      content: `# Stripe Subscription Integration

Here's a step-by-step guide:

## 1. Create Products and Prices

\`\`\`typescript
const product = await stripe.products.create({
  name: 'Pro Plan',
  description: 'Monthly subscription'
});

const price = await stripe.prices.create({
  product: product.id,
  unit_amount: 1999,
  currency: 'usd',
  recurring: { interval: 'month' }
});
\`\`\`

## 2. Create Checkout Session

\`\`\`typescript
const session = await stripe.checkout.sessions.create({
  mode: 'subscription',
  payment_method_types: ['card'],
  line_items: [{
    price: price.id,
    quantity: 1
  }],
  success_url: 'https://yourapp.com/success',
  cancel_url: 'https://yourapp.com/cancel'
});
\`\`\`

## 3. Handle Webhooks

Don't forget to verify webhook signatures!`,
      createdAt: '2026-06-30T14:01:00Z',
      tokens: 134
    }
  ]
};

export const mockContextFiles: ContextFile[] = [
  {
    id: 'file-1',
    name: 'Q2_Financial_Report.pdf',
    type: 'pdf',
    status: 'ready',
    tokenCount: 12450,
    usageCount: 34,
    isGloballyLoaded: true,
    lastUpdated: '2026-06-28T09:00:00Z',
    size: 2450000
  },
  {
    id: 'file-2',
    name: 'Employee_Handbook.docx',
    type: 'docx',
    status: 'ready',
    tokenCount: 8320,
    usageCount: 18,
    isGloballyLoaded: true,
    lastUpdated: '2026-06-25T14:30:00Z',
    size: 1200000
  },
  {
    id: 'file-3',
    name: 'API_Documentation.md',
    type: 'md',
    status: 'ready',
    tokenCount: 15670,
    usageCount: 56,
    isGloballyLoaded: true,
    lastUpdated: '2026-07-01T11:00:00Z',
    size: 890000
  },
  {
    id: 'file-4',
    name: 'system_architecture.txt',
    type: 'txt',
    status: 'ready',
    tokenCount: 5670,
    usageCount: 23,
    isGloballyLoaded: false,
    lastUpdated: '2026-06-20T16:00:00Z',
    size: 450000
  },
  {
    id: 'file-5',
    name: 'database_schema.json',
    type: 'json',
    status: 'ready',
    tokenCount: 2340,
    usageCount: 12,
    isGloballyLoaded: true,
    lastUpdated: '2026-06-15T10:00:00Z',
    size: 180000
  },
  {
    id: 'file-6',
    name: 'sales_data_Q2.csv',
    type: 'csv',
    status: 'processing',
    tokenCount: 0,
    usageCount: 0,
    isGloballyLoaded: false,
    lastUpdated: '2026-07-02T08:00:00Z',
    size: 3400000
  },
  {
    id: 'file-7',
    name: 'source_code_analysis.py',
    type: 'code',
    status: 'pending',
    tokenCount: 0,
    usageCount: 0,
    isGloballyLoaded: false,
    lastUpdated: '2026-07-02T09:30:00Z',
    size: 560000
  },
  {
    id: 'file-8',
    name: 'Customer_Presentation.pdf',
    type: 'pdf',
    status: 'ready',
    tokenCount: 9870,
    usageCount: 8,
    isGloballyLoaded: true,
    lastUpdated: '2026-06-22T13:00:00Z',
    size: 4500000
  }
];

export const mockSessionContextFiles: SessionContextFile[] = mockContextFiles.map(f => ({
  ...f,
  isSelected: f.isGloballyLoaded && ['file-1', 'file-3', 'file-5'].includes(f.id)
}));

export const mockGPUMetrics: GPUMetrics = {
  gpuName: 'NVIDIA A100 80GB',
  totalVRAM: 81920,
  usedVRAM: 52480,
  freeVRAM: 29440,
  modelMemory: 40960,
  kvCacheMemory: 11520,
  activeSessions: 12,
  loadedContextTokens: 84750,
  prefixCacheHitRate: 0.67,
  tokensPerSecond: 42.5,
  averageLatency: 125,
  timestamp: new Date().toISOString()
};

export function generateMetricsHistory(): GPUMetrics[] {
  const history: GPUMetrics[] = [];
  const now = Date.now();

  for (let i = 0; i < 60; i++) {
    const timestamp = new Date(now - (59 - i) * 60000).toISOString();
    history.push({
      gpuName: 'NVIDIA A100 80GB',
      totalVRAM: 81920,
      usedVRAM: 45000 + Math.random() * 20000,
      freeVRAM: 81920 - (45000 + Math.random() * 20000),
      modelMemory: 40960,
      kvCacheMemory: 8000 + Math.random() * 8000,
      activeSessions: Math.floor(8 + Math.random() * 10),
      loadedContextTokens: 70000 + Math.floor(Math.random() * 30000),
      prefixCacheHitRate: 0.5 + Math.random() * 0.3,
      tokensPerSecond: 35 + Math.random() * 15,
      averageLatency: 100 + Math.random() * 50,
      timestamp
    });
  }

  return history;
}
