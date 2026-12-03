from rest_framework import generics
from rest_framework.permissions import IsAuthenticated, AllowAny, BasePermission
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework.exceptions import PermissionDenied
from django.db.models import Q
from .serializers import *
from accounts.models import CustomUser
from .models import *
from django_filters.rest_framework import DjangoFilterBackend
from .filters import CourseFilter
from .pagination import CoursePagination


class IsLMSAdmin(BasePermission):
    def has_permission(self, request, view):
        user = request.user
        return bool(
            user
            and user.is_authenticated
            and (user.is_staff or getattr(user, 'role', None) == 'admin')
        )


class AdminDashboardView(APIView):
    permission_classes = [IsLMSAdmin]

    def get(self, request):
        courses = Course.objects.select_related('category', 'creator').order_by('-created_at')[:100]
        return Response({
            'stats': {
                'users': CustomUser.objects.count(),
                'courses': Course.objects.count(),
                'pending_courses': Course.objects.filter(status='PENDING').count(),
                'approved_courses': Course.objects.filter(status='ACCEPTED').count(),
                'enrollments': Enroll.objects.count(),
            },
            'courses': AdminCourseSerializer(courses, many=True).data,
        })


class AdminCourseModerationView(generics.UpdateAPIView):
    queryset = Course.objects.all()
    serializer_class = AdminCourseModerationSerializer
    permission_classes = [IsLMSAdmin]

class CategoryListCreateAPIView(generics.ListCreateAPIView):
    queryset = Category.objects.all()
    serializer_class = CategorySerialzier
    permission_classes = [IsAuthenticated]


class CategoryRetrieveUpdateDestroyAPIView(generics.RetrieveUpdateDestroyAPIView):
    queryset = Category.objects.all()
    serializer_class = CategorySerialzier
    permission_classes = [IsAuthenticated]


class CourseListCreateAPIView(generics.ListCreateAPIView):
    serializer_class = CourseSerialzier
    pagination_class = CoursePagination

    filter_backends = [DjangoFilterBackend]
    filterset_class = CourseFilter

    def get_queryset(self):
        return Course.objects.filter(
            status='ACCEPTED',
            is_active=True
        )

    def get_permissions(self):
        if self.request.method == 'POST':
            return [IsAuthenticated()]
        return [AllowAny()]

    def perform_create(self, serializer):
        serializer.save(creator=self.request.user)


class CourseRetrieveUpdateDestroyAPIView(generics.RetrieveUpdateDestroyAPIView):
    serializer_class = CourseSerialzier

    def get_queryset(self):
        if not self.request.user.is_authenticated:
            return Course.objects.filter(status='ACCEPTED',is_active=True)
        if self.request.user.is_staff:
            return Course.objects.all()
        return Course.objects.filter(Q(status='ACCEPTED', is_active=True) |Q(creator=self.request.user)).distinct()

    def get_permissions(self):
        if self.request.method in ['GET', 'UPDATE', 'DESTROY']:
            return [AllowAny()]
        return [IsAuthenticated()]

    def update(self, request, *args, **kwargs):
        course = self.get_object()
        if course.creator != request.user and not request.user.is_staff:
            raise PermissionDenied("You cannot edit this course!")
        return super().update(request, *args, **kwargs)

    def destroy(self, request, *args, **kwargs):
        course = self.get_object()
        if course.creator != request.user and not request.user.is_staff:
            raise PermissionDenied("You cannot delete this course!")
        return super().destroy(request, *args, **kwargs)



class ResourseListCreateAPIView(generics.ListCreateAPIView):
    queryset = Resourse.objects.all()
    serializer_class = ResourseSerialzier
    permission_classes = [IsAuthenticated]


class ResourseRetrieveUpdateDestroyAPIView(generics.RetrieveUpdateDestroyAPIView):
    queryset = Resourse.objects.all()
    serializer_class = ResourseSerialzier
    permission_classes = [IsAuthenticated]



class ReviewListCreateAPIView(generics.ListCreateAPIView):
    queryset = Review.objects.all()
    serializer_class = ReviewSerialzier
    permission_classes = [IsAuthenticated]


class ReviewRetrieveUpdateDestroy(generics.RetrieveUpdateDestroyAPIView):
    queryset = Review.objects.all()
    serializer_class = ReviewSerialzier
    permission_classes = [IsAuthenticated]



class PurchaseView(generics.CreateAPIView):
    serializer_class = PurchaseSerializer
    permission_classes = [IsAuthenticated]

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        course_title = serializer.validated_data['course_title']
        try:
            course = Course.objects.get(title=course_title,status='ACCEPTED',is_active=True)
        except Course.DoesNotExist:
            return Response({"error": "Course not found"},status=status.HTTP_404_NOT_FOUND)

        user = request.user
        
        if Enroll.objects.filter(user=user, course=course).exists():
            return Response({"error": "You already bought this course"},status=status.HTTP_400_BAD_REQUEST)

        if user.balance < course.price:
            return Response({"error": "Not enough balance"},status=status.HTTP_400_BAD_REQUEST)
        user.balance -= course.price
        user.save()

        Enroll.objects.create(user=user,course=course)
        return Response(
            {
                "message": "Course purchased successfully",
                "course": course.title,
                "balance": user.balance
            },status=status.HTTP_201_CREATED)
