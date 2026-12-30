import { Router } from 'express';

const healthRoutes = Router();

healthRoutes.get('/health', (_request, response) => {
  response.status(200).json({
    success: true,
    message: 'FitTrack backend is running',
    data: { status: 'healthy' }
  });
});

export default healthRoutes;
